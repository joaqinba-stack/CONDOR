import { sendEmail } from "../email";
import type { Locale } from "../i18n";
import { getStore } from "../store";
import type { CrmStatus, Order, Video } from "../types";
import { buildCrmMessage, type MessageKind } from "./messages";
import { computeStatus, DAY, WARN_DAYS, type FanStatus, type Purchase } from "./rules";
import { isSimilar, suggest } from "./similar";

/**
 * Motor del CRM: calcula el estado de cada fan con las reglas de rules.ts, lo compara con el
 * último guardado y dispara los mensajes automáticos. Cada mensaje sale una sola vez
 * (crm_messages), y nunca a quien pidió no recibirlos.
 */

export const EARLY_ACCESS_HOURS = 72;
const DEFAULT_RATE = 1450;

async function usdRate(): Promise<number> {
  const r = Number(await getStore().getSetting("usd_ars_rate"));
  return r > 0 ? r : DEFAULT_RATE;
}

/** Órdenes pagadas → compras en dólares (las de pesos, con la cotización configurada). */
export function toPurchases(orders: Order[], rate: number): Purchase[] {
  return orders
    .filter((o) => o.status === "pagada" && o.amount_cents > 0)
    .map((o) => ({
      at: Date.parse(o.paid_at ?? o.created_at),
      usd: o.currency === "USD" ? o.amount_cents / 100 : o.amount_cents / 100 / rate,
      videoId: o.video_id,
    }));
}

export async function fanStatus(email: string, now = Date.now()): Promise<FanStatus> {
  const orders = await getStore().listPaidOrders(email);
  return computeStatus(toPurchases(orders, await usdRate()), now);
}

export async function isPerro(email: string | null, now = Date.now()): Promise<boolean> {
  return !!email && (await fanStatus(email, now)).activo;
}

const iso = (ms: number | null) => (ms === null ? null : new Date(ms).toISOString());

async function boughtVideos(orders: Order[]): Promise<Video[]> {
  const store = getStore();
  const ids = [...new Set(orders.map((o) => o.video_id))];
  return (await Promise.all(ids.map((id) => store.getVideoById(id)))).filter((v): v is Video => v !== null);
}

/** Manda un mensaje si no se mandó antes (mismo tipo y referencia) y el fan no se dio de baja. */
async function deliver(
  email: string,
  kind: MessageKind,
  ref: string,
  ctx: { locale: Locale; status: FanStatus; now: number },
  extra: { suggested?: Video[]; video?: Video } = {},
): Promise<boolean> {
  const store = getStore();
  if (await store.isCrmOptedOut(email)) return false;
  if (!(await store.recordCrmMessage(email, kind, ref))) return false;
  try {
    await sendEmail(buildCrmMessage(kind, { email, ...ctx }, extra));
  } catch (err) {
    console.error(`[crm] no se pudo enviar "${kind}" a ${email}`, err);
  }
  return true;
}

export interface EvalResult {
  email: string;
  status: FanStatus;
  sent: MessageKind[];
}

/** Recalcula un fan y dispara lo que corresponda: bienvenida, aviso de 5 días o pérdida. */
export async function evaluateFan(email: string, now = Date.now(), opts: { silent?: boolean } = {}): Promise<EvalResult> {
  const store = getStore();
  const orders = await store.listPaidOrders(email);
  const status = computeStatus(toPurchases(orders, await usdRate()), now);
  const prev = await store.getCrmStatus(email);
  const locale: Locale = orders.at(-1)?.locale === "en" ? "en" : "es";
  const ctx = { locale, status, now };
  const sent: MessageKind[] = [];

  if (!opts.silent) {
    if (status.activo && !prev?.activo) {
      if (await deliver(email, "bienvenida", iso(status.desde)!, ctx)) sent.push("bienvenida");
    }
    if (!status.activo && prev?.activo) {
      if (await deliver(email, "perdida", prev.vence ?? iso(now)!, ctx)) sent.push("perdida");
    }
    if (status.activo && status.vence !== null && status.vence - now <= WARN_DAYS * DAY) {
      const suggested = suggest(await store.listPublishedVideos(), await boughtVideos(orders));
      // Una vez por cada vencimiento: si una compra lo extiende, puede volver a avisarse.
      if (await deliver(email, "aviso5", iso(status.vence)!, ctx, { suggested })) sent.push("aviso5");
    }
  }

  const row: CrmStatus = {
    email,
    activo: status.activo,
    via: status.via,
    desde: iso(status.desde),
    vence: iso(status.vence),
    updated_at: new Date(now).toISOString(),
  };
  await store.saveCrmStatus(row);
  return { email, status, sent };
}

/** Todos los fans con compras (para el chequeo diario: vencimientos y avisos de 5 días). */
export async function evaluateAll(now = Date.now(), opts: { silent?: boolean } = {}): Promise<EvalResult[]> {
  const store = getStore();
  const emails = new Set([
    ...(await store.listPaidOrders()).map((o) => o.email),
    // Los que eran Perros y ya no tienen compras válidas (reembolsos) también se revisan.
    ...(await store.listCrmStatuses()).filter((s) => s.activo).map((s) => s.email),
  ]);
  const out: EvalResult[] = [];
  for (const email of emails) out.push(await evaluateFan(email, now, opts));
  return out;
}

/** Después de una compra o un reembolso. Un error del CRM nunca rompe la compra. */
export async function evaluateFanSafely(email: string): Promise<void> {
  try {
    await evaluateFan(email);
  } catch (err) {
    console.error("[crm] no se pudo evaluar al fan", err);
  }
}

/** ¿Este producto está todavía en acceso anticipado (solo para Perros)? */
export const inEarlyAccess = (v: Video, now = Date.now()) => !!v.public_at && Date.parse(v.public_at) > now;

/**
 * Se publicó un producto: queda 72 h solo para Perros y se avisa a los Perros cuyo historial
 * se parece. Si ya había sido público antes (se ocultó y se vuelve a publicar), no se repite.
 */
export async function onVideoPublished(video: Video, now = Date.now()): Promise<{ notified: string[] }> {
  const store = getStore();
  if (video.public_at && Date.parse(video.public_at) <= now) return { notified: [] };
  const publicAt = video.public_at ?? new Date(now + EARLY_ACCESS_HOURS * 3600_000).toISOString();
  const updated = (await store.updateVideo(video.id, { public_at: publicAt })) ?? { ...video, public_at: publicAt };

  const notified: string[] = [];
  const rate = await usdRate();
  const all = await store.listPaidOrders();
  const byEmail = new Map<string, Order[]>();
  for (const o of all) byEmail.set(o.email, [...(byEmail.get(o.email) ?? []), o]);

  for (const [email, orders] of byEmail) {
    const status = computeStatus(toPurchases(orders, rate), now);
    if (!status.activo) continue;
    const bought = await boughtVideos(orders);
    if (bought.some((b) => b.id === updated.id) || !isSimilar(updated, bought)) continue;
    const locale: Locale = orders.at(-1)?.locale === "en" ? "en" : "es";
    if (await deliver(email, "parecido", updated.id, { locale, status, now }, { video: updated })) notified.push(email);
  }
  return { notified };
}

/** Publica un producto y dispara el acceso anticipado. Lo usan todos los caminos que publican. */
export async function publishVideo(videoId: string, now = Date.now()): Promise<Video | null> {
  const store = getStore();
  const video = await store.updateVideo(videoId, { status: "publicado" });
  if (!video) return null;
  try {
    await onVideoPublished(video, now);
  } catch (err) {
    console.error("[crm] no se pudo procesar la publicación", err);
  }
  return (await store.getVideoById(videoId)) ?? video;
}

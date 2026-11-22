import type { MemoryStore } from "../store/memory";
import type { Order, Video } from "../types";
import { computeStatus, DAY } from "./rules";

/**
 * Solo modo demo: compras de ejemplo con fechas pasadas para que el CRM tenga qué mostrar.
 * Un fan por caso: frecuente, racha a punto de vencer, alto gasto, uno que la perdió y uno al
 * que le falta una compra. Además, el producto más nuevo queda en acceso anticipado.
 */
export function seedCrmDemo(store: MemoryStore, now = Date.now()): void {
  const videos = store.videos
    .filter((v) => v.status === "publicado" && v.kind === "video" && v.price_usd_cents > 0)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  if (videos.length < 8) return;

  // El más nuevo: acceso anticipado (le quedan 60 horas).
  const fresh = videos[0];
  fresh.public_at = new Date(now + 60 * 3600_000).toISOString();
  const pool = videos.slice(1);

  let n = 0;
  const buy = (email: string, daysAgo: number, video: Video, locale = "es") => {
    const at = new Date(now - daysAgo * DAY).toISOString();
    const order: Order = {
      id: `demo-crm-${n++}`,
      email,
      video_id: video.id,
      provider: n % 3 === 0 ? "paypal" : "mercadopago",
      provider_ref: `demo-${n}`,
      currency: n % 3 === 0 ? "USD" : "ARS",
      amount_cents: n % 3 === 0 ? video.price_usd_cents : video.price_ars_cents,
      status: "pagada",
      locale,
      created_at: at,
      paid_at: at,
    };
    store.orders.push(order);
    store.entitlements.push({ email, video_id: video.id, order_id: order.id, created_at: at });
  };

  // Frecuente: dos compras a 13 días, la última hace 12 → le quedan 8.
  buy("lucia@ejemplo.com", 25, pool[0]);
  buy("lucia@ejemplo.com", 12, pool[1]);
  // Racha a punto de vencer: 4 compras en días seguidos, la más vieja hace 38 → le quedan 2.
  [38, 37, 36, 35].forEach((d, i) => buy("martin@ejemplo.com", d, pool[2 + i], "en"));
  // Alto gasto: muchas compras caras hace 2 a 3 meses.
  pool
    .slice()
    .sort((a, b) => b.price_usd_cents - a.price_usd_cents)
    .slice(0, 22)
    .forEach((v, i) => buy("sofia@ejemplo.com", 90 - i * 2, v));
  // La perdió: dos compras cercanas hace 2 meses.
  buy("diego@ejemplo.com", 60, pool[8]);
  buy("diego@ejemplo.com", 52, pool[9]);
  // Le falta una: una sola compra hace 5 días (si compra otra antes de 15 días, gana).
  buy("ana@ejemplo.com", 5, pool[10]);

  store.orders.sort((a, b) => b.created_at.localeCompare(a.created_at));

  // Estado inicial ya guardado (sin mensajes): así la bienvenida no se repite para quienes
  // "ya eran" Perros; los avisos de vencimiento salen en el próximo chequeo.
  const rate = Number(store.settings.get("usd_ars_rate")) || 1450;
  for (const email of new Set(store.orders.map((o) => o.email))) {
    const ps = store.orders
      .filter((o) => o.email === email && o.status === "pagada" && o.amount_cents > 0)
      .map((o) => ({
        at: Date.parse(o.paid_at!),
        usd: o.currency === "USD" ? o.amount_cents / 100 : o.amount_cents / 100 / rate,
        videoId: o.video_id,
      }));
    const st = computeStatus(ps, now);
    // diego "era" Perro y la perdió: se guarda como activo para que el chequeo dispare el aviso.
    const activo = st.activo || email === "diego@ejemplo.com";
    store.crmStatuses.set(email, {
      email,
      activo,
      via: st.via ?? (activo ? "frecuente" : null),
      desde: st.desde ? new Date(st.desde).toISOString() : null,
      vence: st.vence ? new Date(st.vence).toISOString() : activo ? new Date(now - 32 * DAY).toISOString() : null,
      updated_at: new Date(now - DAY).toISOString(),
    });
  }
}

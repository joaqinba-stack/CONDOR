import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mails = vi.hoisted(() => [] as { to: string; subject: string }[]);
vi.mock("@/lib/email", async (orig) => ({
  ...(await orig<typeof import("@/lib/email")>()),
  sendEmail: vi.fn(async (m: { to: string; subject: string }) => void mails.push({ to: m.to, subject: m.subject })),
  sendPurchaseEmail: vi.fn(async () => {}),
}));
vi.mock("@/lib/i18n", async (orig) => ({ ...(await orig<typeof import("@/lib/i18n")>()), getLocale: async () => "es" }));

import { POST as checkout } from "@/app/api/checkout/route";
import { evaluateFan, inEarlyAccess, onVideoPublished, publishVideo } from "@/lib/crm/engine";
import { DAY } from "@/lib/crm/rules";
import { fulfillOrder, refundOrder } from "@/lib/fulfill";
import { setStoreForTests } from "@/lib/store";
import { demoVideos } from "@/lib/store/fixtures";
import { MemoryStore } from "@/lib/store/memory";
import type { Video } from "@/lib/types";

const NOW = Date.UTC(2026, 10, 22, 12);
const base = demoVideos.find((v) => v.kind === "video")!;
const mk = (id: string, tags: string[], extra: Partial<Video> = {}): Video => ({
  ...base,
  id,
  slug: `v-${id}`,
  title: `Video ${id}`,
  price_usd_cents: 1000,
  price_ars_cents: 1450000,
  tags,
  public_at: null,
  status: "publicado",
  ...extra,
});

let store: MemoryStore;
const kinds = () => store.crmMessages.map((m) => `${m.kind}:${m.email}`).sort();

/** Compra pagada en una fecha dada (días antes de NOW). */
async function paid(email: string, videoId: string, daysAgo: number, usd = 10) {
  const o = await store.createOrder({ email, video_id: videoId, provider: "paypal", currency: "USD", amount_cents: usd * 100, locale: "es" });
  await store.transitionOrder(o.id, ["pendiente"], "pagada", { paid_at: new Date(NOW - daysAgo * DAY).toISOString() });
  await store.grantEntitlement(email, videoId, o.id);
  return o;
}

beforeEach(() => {
  store = new MemoryStore([mk("a", ["Twerk", "Outdoors"]), mk("b", ["Twerk", "Dance"]), mk("c", ["Cosplay"]), mk("d", ["Twerk", "Outdoors", "Dance"])]);
  setStoreForTests(store);
  mails.length = 0;
  delete process.env.SUPABASE_URL;
});

describe("Mensajes automáticos", () => {
  it("al ganar la etiqueta sale la bienvenida, una sola vez", async () => {
    await paid("ana@mail.com", "a", 10);
    expect((await evaluateFan("ana@mail.com", NOW)).sent).toEqual([]);
    await paid("ana@mail.com", "b", 2);
    expect((await evaluateFan("ana@mail.com", NOW)).sent).toEqual(["bienvenida"]);
    expect((await evaluateFan("ana@mail.com", NOW)).sent).toEqual([]);
    expect(mails.map((m) => m.to)).toEqual(["ana@mail.com"]);
    expect(mails[0].subject).toContain("«Perro»");
  });

  it("faltando 5 días o menos sale el aviso, una vez por vencimiento", async () => {
    await paid("ana@mail.com", "a", 20);
    await paid("ana@mail.com", "b", 16); // frecuente: vence en 4 días
    await evaluateFan("ana@mail.com", NOW - 15 * DAY); // ya era Perro (bienvenida)
    const r = await evaluateFan("ana@mail.com", NOW);
    expect(r.sent).toEqual(["aviso5"]);
    expect((await evaluateFan("ana@mail.com", NOW + DAY)).sent).toEqual([]);
    // Compra de nuevo: el vencimiento se extiende y, cuando vuelva a faltar poco, avisa otra vez.
    await paid("ana@mail.com", "c", 0);
    expect((await evaluateFan("ana@mail.com", NOW + 16 * DAY)).sent).toEqual(["aviso5"]);
  });

  it("al perder la etiqueta sale el aviso con lo que le falta", async () => {
    await paid("ana@mail.com", "a", 30);
    await paid("ana@mail.com", "b", 25);
    await evaluateFan("ana@mail.com", NOW - 24 * DAY);
    expect((await evaluateFan("ana@mail.com", NOW)).sent).toEqual(["perdida"]);
    expect((await evaluateFan("ana@mail.com", NOW + DAY)).sent).toEqual([]);
  });

  it("un reembolso puede hacerle perder la etiqueta", async () => {
    await paid("ana@mail.com", "a", 5);
    const o = await paid("ana@mail.com", "b", 1);
    await evaluateFan("ana@mail.com", NOW);
    expect((await store.getCrmStatus("ana@mail.com"))?.activo).toBe(true);
    await refundOrder(o.id);
    expect((await store.getCrmStatus("ana@mail.com"))?.activo).toBe(false);
  });

  it("si pidió no recibir avisos, no se le manda nada", async () => {
    await store.setCrmOptOut("ana@mail.com");
    await paid("ana@mail.com", "a", 10);
    await paid("ana@mail.com", "b", 2);
    expect((await evaluateFan("ana@mail.com", NOW)).sent).toEqual([]);
    expect(mails).toHaveLength(0);
    expect((await store.getCrmStatus("ana@mail.com"))?.activo).toBe(true);
  });

  it("una compra que hace ganar la etiqueta dispara la bienvenida desde el pago", async () => {
    await paid("ana@mail.com", "a", 3);
    const o = await store.createOrder({ email: "ana@mail.com", video_id: "b", provider: "paypal", currency: "USD", amount_cents: 1000, locale: "es" });
    await fulfillOrder(o.id, { provider: "paypal", providerRef: "x", amountCents: 1000, currency: "USD" });
    expect(kinds()).toEqual(["bienvenida:ana@mail.com"]);
  });

  it("un error del CRM no rompe la compra", async () => {
    const spy = vi.spyOn(store, "listPaidOrders").mockRejectedValue(new Error("base caída"));
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const o = await store.createOrder({ email: "ana@mail.com", video_id: "a", provider: "paypal", currency: "USD", amount_cents: 1000, locale: "es" });
    expect(await fulfillOrder(o.id, { provider: "paypal", providerRef: "x", amountCents: 1000, currency: "USD" })).toBe("fulfilled");
    expect(await store.hasEntitlement("ana@mail.com", "a")).toBe(true);
    spy.mockRestore();
    err.mockRestore();
  });
});

describe("Video nuevo", () => {
  it("queda 72 h en acceso anticipado y avisa solo a los Perros con compras parecidas", async () => {
    // ana: Perro que compra Twerk/Outdoors. beto: Perro que compra Cosplay. carla: no es Perro.
    await paid("ana@mail.com", "a", 4);
    await paid("ana@mail.com", "b", 2);
    await paid("beto@mail.com", "c", 4);
    await paid("beto@mail.com", "c", 2);
    await paid("carla@mail.com", "a", 2);
    store.videos.push(mk("nuevo", ["Twerk", "Outdoors"], { status: "borrador" }));

    const v = await publishVideo("nuevo", NOW);
    expect(v?.status).toBe("publicado");
    expect(v?.public_at).toBe(new Date(NOW + 72 * 3600_000).toISOString());
    expect(inEarlyAccess(v!, NOW)).toBe(true);
    expect(inEarlyAccess(v!, NOW + 72 * 3600_000)).toBe(false);
    expect(kinds()).toEqual(["parecido:ana@mail.com"]);

    // Volver a publicarlo no repite el aviso ni reinicia el plazo.
    expect((await onVideoPublished(v!, NOW + 3600_000)).notified).toEqual([]);
    expect((await store.getVideoById("nuevo"))?.public_at).toBe(v?.public_at);
  });

  it("durante el acceso anticipado solo compran los Perros", async () => {
    await paid("ana@mail.com", "a", 4);
    await paid("ana@mail.com", "b", 2);
    store.videos.push(mk("nuevo", ["Twerk"], { public_at: new Date(Date.now() + 3600_000).toISOString() }));
    const req = (email: string) =>
      new NextRequest("http://localhost/api/checkout", { method: "POST", body: JSON.stringify({ slug: "v-nuevo", email, provider: "paypal" }) });

    expect((await checkout(req("carla@mail.com"))).status).toBe(403);
    // ana es Perro hoy (compras recientes respecto de la fecha real).
    store.orders.forEach((o) => (o.paid_at = new Date(Date.now() - 2 * DAY).toISOString()));
    expect((await checkout(req("ana@mail.com"))).status).toBe(200);

    // Pasadas las 72 h, cualquiera.
    store.videos.find((x) => x.id === "nuevo")!.public_at = new Date(Date.now() - 1000).toISOString();
    expect((await checkout(req("carla@mail.com"))).status).toBe(200);
  });
});

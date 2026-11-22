import { describe, expect, it } from "vitest";
import { computeStatus, DAY, type Purchase } from "@/lib/crm/rules";

const T0 = Date.UTC(2026, 0, 1);
const d = (n: number) => T0 + n * DAY;
let seq = 0;
const p = (day: number, usd = 10): Purchase => ({ at: d(day), usd, videoId: `v${seq++}` });

describe("Comprador frecuente", () => {
  it("gana con 2 compras a menos de 20 días, y vence 20 días después de la última", () => {
    const ps = [p(0), p(19)];
    const s = computeStatus(ps, d(19));
    expect(s).toMatchObject({ activo: true, via: "frecuente", vence: d(39), diasRestantes: 20 });
    expect(computeStatus(ps, d(38.9)).activo).toBe(true);
    expect(computeStatus(ps, d(39)).activo).toBe(false);
  });

  it("no gana si entre las dos compras pasaron 20 días o más", () => {
    expect(computeStatus([p(0), p(20)], d(20)).porVia.frecuente.activo).toBe(false);
    expect(computeStatus([p(0), p(21)], d(21)).activo).toBe(false);
  });

  it("cada compra dentro del plazo lo renueva; si pasan más de 20 días, lo pierde", () => {
    const ps = [p(0), p(10), p(25), p(40)];
    expect(computeStatus(ps, d(55))).toMatchObject({ activo: true, vence: d(60), desde: d(10) });
    expect(computeStatus(ps, d(61)).activo).toBe(false);
  });

  it("después de perderla, necesita otra vez 2 compras cercanas", () => {
    const ps = [p(0), p(10), p(50)];
    expect(computeStatus(ps, d(50)).porVia.frecuente.activo).toBe(false);
    expect(computeStatus([...ps, p(60)], d(60))).toMatchObject({ activo: true, via: "frecuente", desde: d(60) });
  });
});

describe("Alto gasto", () => {
  it("gana al pasar US$ 500 y dura 100 días", () => {
    const ps = [p(0, 300), p(30, 201)];
    expect(computeStatus(ps, d(31))).toMatchObject({ activo: true, via: "gasto", vence: d(130), desde: d(30) });
    expect(computeStatus(ps, d(130)).activo).toBe(false);
  });

  it("no gana con US$ 500 justos (tiene que ser más)", () => {
    expect(computeStatus([p(0, 250), p(50, 250)], d(50)).porVia.gasto.activo).toBe(false);
  });

  it("suma 20 días por cada video que compra mientras la tiene", () => {
    const ps = [p(0, 501), p(90, 5), p(150, 5)];
    // 0 → vence 100; compra el día 90 → 120; compra el 150: ya había vencido, no suma.
    expect(computeStatus(ps, d(119)).porVia.gasto).toMatchObject({ activo: true, vence: d(120) });
    expect(computeStatus(ps, d(151)).porVia.gasto.activo).toBe(false);
  });

  it("el contador vuelve a 0 al ganarla", () => {
    const ps = [p(0, 501), p(200, 400)];
    const s = computeStatus(ps, d(201));
    expect(s.porVia.gasto.activo).toBe(false);
    expect(s.progreso.gastoFaltaUsd).toBe(100);
  });

  it("si vuelve a pasar US$ 500 estando activa, vale el vencimiento mayor", () => {
    const ps = [p(0, 501), p(50, 501)];
    // Día 50: +20 (vence 120) y vuelve a ganar: max(120, 150) = 150.
    expect(computeStatus(ps, d(51)).porVia.gasto).toMatchObject({ activo: true, vence: d(150), desde: d(0) });
  });
});

describe("Racha", () => {
  it("gana con 4 compras en 40 días y vence cuando la más vieja de las 4 cumple 40 días", () => {
    const ps = [p(0), p(30), p(31), p(39)];
    const s = computeStatus(ps, d(39));
    expect(s.porVia.racha).toMatchObject({ activo: true, desde: d(39), vence: d(40) });
    expect(computeStatus(ps, d(40)).porVia.racha.activo).toBe(false);
  });

  it("con una quinta compra sigue: la ventana se corre", () => {
    const ps = [p(0), p(30), p(31), p(39), p(39.5)];
    expect(computeStatus(ps, d(45)).porVia.racha).toMatchObject({ activo: true, vence: d(70), desde: d(39) });
  });

  it("4 compras en 40 días o más no alcanzan", () => {
    expect(computeStatus([p(0), p(10), p(20), p(40)], d(40)).porVia.racha.activo).toBe(false);
    expect(computeStatus([p(0), p(10), p(20)], d(20)).progreso.rachaFaltan).toBe(1);
  });
});

describe("Varias vías y casos generales", () => {
  it("si cumple varias, vale la que da más tiempo", () => {
    // Frecuente vence el 35 (15 + 20); alto gasto, el 115.
    const ps = [p(0, 300), p(15, 250)];
    expect(computeStatus(ps, d(16))).toMatchObject({ via: "gasto", vence: d(115) });
    expect(computeStatus(ps, d(16)).porVia.frecuente).toMatchObject({ activo: true, vence: d(35) });
  });

  it("las compras gratis no cuentan", () => {
    expect(computeStatus([p(0, 0), p(5, 0), p(6, 0), p(7, 0)], d(7)).activo).toBe(false);
  });

  it("ignora compras futuras (sirve para calcular el pasado)", () => {
    const ps = [p(0), p(10), p(100), p(105)];
    expect(computeStatus(ps, d(15))).toMatchObject({ activo: true, vence: d(30) });
    expect(computeStatus(ps, d(50)).activo).toBe(false);
  });

  it("sin compras no es Perro y le faltan todas las vías", () => {
    expect(computeStatus([], d(0))).toMatchObject({
      activo: false,
      via: null,
      diasRestantes: 0,
      progreso: { frecuenteHasta: null, rachaFaltan: 4, gastoFaltaUsd: 500 },
    });
  });

  it("con una compra reciente, ganaría comprando otra antes de los 20 días", () => {
    expect(computeStatus([p(0)], d(5)).progreso.frecuenteHasta).toBe(d(20));
  });
});

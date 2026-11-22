/**
 * Reglas de la etiqueta «Perro». Función pura: el estado de un fan depende solo de su
 * historial de compras y de la fecha. No lee la base ni manda nada.
 *
 * Vías (alcanza con una; si cumple varias, vale la que le da más tiempo):
 * - Frecuente: 2 compras con menos de 20 días entre una y otra. Sigue mientras compre al menos
 *   1 video cada 20 días; vence 20 días después de su última compra.
 * - Alto gasto: acumula más de US$ 500 (el contador vuelve a 0 al ganarla). Dura 100 días,
 *   +20 por cada video que compre mientras la tiene. Si vuelve a juntar más de US$ 500 estando
 *   activa, el vencimiento pasa a ser el mayor entre el actual y 100 días desde ese momento.
 * - Racha: 4 compras en los últimos 40 días. Vence cuando la cuarta más reciente cumple 40 días.
 */

export const DAY = 86_400_000;
export const FREQ_GAP_DAYS = 20;
export const SPEND_THRESHOLD_USD = 500;
export const SPEND_DAYS = 100;
export const SPEND_BONUS_DAYS = 20;
export const STREAK_COUNT = 4;
export const STREAK_DAYS = 40;
export const WARN_DAYS = 5;

export type Via = "frecuente" | "gasto" | "racha";

export interface Purchase {
  /** Momento de la compra (ms). */
  at: number;
  /** Valor en dólares (las compras en pesos ya convertidas). */
  usd: number;
  videoId: string;
}

export interface ViaStatus {
  activo: boolean;
  /** Desde cuándo la tiene sin cortes (ms), si está activa. */
  desde: number | null;
  /** Cuándo vence (ms), si está activa. */
  vence: number | null;
}

export interface FanStatus {
  activo: boolean;
  via: Via | null;
  desde: number | null;
  vence: number | null;
  diasRestantes: number;
  porVia: Record<Via, ViaStatus>;
  /** Para "cuánto le falta" cuando no es Perro (o para mostrar avance). */
  progreso: {
    /** Si compra antes de esta fecha, gana por frecuente (ms). */
    frecuenteHasta: number | null;
    /** Compras que le faltan en los próximos días para la racha. */
    rachaFaltan: number;
    /** Dólares que le faltan para alto gasto. */
    gastoFaltaUsd: number;
  };
}

const inactive = (): ViaStatus => ({ activo: false, desde: null, vence: null });

function frecuente(ps: Purchase[], now: number): ViaStatus {
  const n = ps.length;
  if (n < 2) return inactive();
  const last = ps[n - 1].at;
  const vence = last + FREQ_GAP_DAYS * DAY;
  if (now >= vence || last - ps[n - 2].at >= FREQ_GAP_DAYS * DAY) return inactive();
  // Inicio de la cadena: retrocede mientras las compras estén a menos de 20 días entre sí.
  let i = n - 1;
  while (i > 0 && ps[i].at - ps[i - 1].at < FREQ_GAP_DAYS * DAY) i--;
  return { activo: true, desde: ps[i + 1].at, vence };
}

function gasto(ps: Purchase[], now: number): ViaStatus & { contador: number } {
  let counter = 0;
  let vence: number | null = null;
  let desde: number | null = null;
  for (const p of ps) {
    const active = vence !== null && p.at < vence;
    if (active) vence! += SPEND_BONUS_DAYS * DAY;
    counter += p.usd;
    if (counter > SPEND_THRESHOLD_USD) {
      if (!active) desde = p.at;
      vence = Math.max(vence !== null && active ? vence : 0, p.at + SPEND_DAYS * DAY);
      counter = 0;
    }
  }
  const activo = vence !== null && now < vence;
  return { activo, desde: activo ? desde : null, vence: activo ? vence : null, contador: counter };
}

function racha(ps: Purchase[], now: number): ViaStatus {
  // Tramos activos: con la compra i tiene 4 en 40 días si la compra i-3 es de hace menos de
  // 40 días; ese tramo dura hasta que la compra i-3 cumple 40 días. Se unen los que se pisan.
  let start: number | null = null;
  let end = -Infinity;
  for (let i = STREAK_COUNT - 1; i < ps.length; i++) {
    const oldest = ps[i - (STREAK_COUNT - 1)].at;
    if (ps[i].at - oldest >= STREAK_DAYS * DAY) continue;
    const until = oldest + STREAK_DAYS * DAY;
    if (start === null || ps[i].at >= end) start = ps[i].at;
    end = Math.max(end, until);
  }
  return start !== null && now < end ? { activo: true, desde: start, vence: end } : inactive();
}

/** Estado de un fan en un momento dado. Ignora compras posteriores a `now`. */
export function computeStatus(purchases: Purchase[], now: number): FanStatus {
  const ps = purchases.filter((p) => p.at <= now && p.usd > 0).sort((a, b) => a.at - b.at);
  const f = frecuente(ps, now);
  const g = gasto(ps, now);
  const r = racha(ps, now);
  const porVia: Record<Via, ViaStatus> = {
    frecuente: f,
    gasto: { activo: g.activo, desde: g.desde, vence: g.vence },
    racha: r,
  };

  let via: Via | null = null;
  for (const v of ["gasto", "racha", "frecuente"] as Via[]) {
    if (porVia[v].activo && (via === null || porVia[v].vence! > porVia[via].vence!)) via = v;
  }
  const activos = (Object.values(porVia) as ViaStatus[]).filter((s) => s.activo);
  const vence = via ? porVia[via].vence : null;
  const last = ps[ps.length - 1]?.at ?? null;
  const recentCount = ps.filter((p) => p.at > now - STREAK_DAYS * DAY).length;

  return {
    activo: via !== null,
    via,
    desde: activos.length ? Math.min(...activos.map((s) => s.desde!)) : null,
    vence,
    diasRestantes: vence ? Math.max(0, Math.ceil((vence - now) / DAY)) : 0,
    porVia,
    progreso: {
      frecuenteHasta: last !== null && now < last + FREQ_GAP_DAYS * DAY ? last + FREQ_GAP_DAYS * DAY : null,
      rachaFaltan: Math.max(0, STREAK_COUNT - recentCount),
      gastoFaltaUsd: Math.max(0, Math.round((SPEND_THRESHOLD_USD - g.contador) * 100) / 100),
    },
  };
}

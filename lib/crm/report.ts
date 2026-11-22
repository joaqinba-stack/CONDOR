import type { Order } from "../types";
import { toPurchases } from "./engine";
import { computeStatus, type FanStatus, type Purchase } from "./rules";

/** Datos para la pantalla de la creadora. Todo se calcula desde el historial de compras. */

export interface PerroRow {
  email: string;
  status: FanStatus;
  ultimaCompra: number;
  totalUsd: number;
}

export interface MonthRow {
  /** "2026-11" */
  mes: string;
  perros: number;
  ingresoPromedioUsd: number;
  /** % de los Perros a fin del mes anterior que siguen siéndolo (null si no había). */
  retencion: number | null;
}

function byFan(orders: Order[], rate: number): Map<string, Purchase[]> {
  const map = new Map<string, Purchase[]>();
  for (const o of orders) {
    const p = toPurchases([o], rate);
    if (p.length) map.set(o.email, [...(map.get(o.email) ?? []), ...p]);
  }
  return map;
}

export function perroList(orders: Order[], rate: number, now = Date.now()): PerroRow[] {
  const rows: PerroRow[] = [];
  for (const [email, ps] of byFan(orders, rate)) {
    const status = computeStatus(ps, now);
    if (!status.activo) continue;
    rows.push({
      email,
      status,
      ultimaCompra: Math.max(...ps.map((p) => p.at)),
      totalUsd: Math.round(ps.reduce((s, p) => s + p.usd, 0) * 100) / 100,
    });
  }
  return rows.sort((a, b) => b.totalUsd - a.totalUsd);
}

export function monthlyReport(orders: Order[], rate: number, now = Date.now(), months = 6): MonthRow[] {
  const fans = byFan(orders, rate);
  const d = new Date(now);
  const rows: MonthRow[] = [];
  let prevPerros: Set<string> | null = null;

  // Un mes antes del primero, para poder calcular la retención del primero.
  for (let i = months; i >= 0; i--) {
    const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1);
    const end = Math.min(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i + 1, 1) - 1, now);
    const perros = new Set<string>();
    let revenue = 0;
    for (const [email, ps] of fans) {
      if (!computeStatus(ps, end).activo) continue;
      perros.add(email);
      revenue += ps.filter((p) => p.at >= start && p.at <= end).reduce((s, p) => s + p.usd, 0);
    }
    if (i < months) {
      const kept = prevPerros ? [...prevPerros].filter((e) => perros.has(e)).length : 0;
      rows.push({
        mes: `${new Date(start).getUTCFullYear()}-${String(new Date(start).getUTCMonth() + 1).padStart(2, "0")}`,
        perros: perros.size,
        ingresoPromedioUsd: perros.size ? Math.round((revenue / perros.size) * 100) / 100 : 0,
        retencion: prevPerros && prevPerros.size ? Math.round((kept / prevPerros.size) * 100) : null,
      });
    }
    prevPerros = perros;
  }
  return rows;
}

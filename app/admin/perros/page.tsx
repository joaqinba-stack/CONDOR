import { monthlyReport, perroList } from "@/lib/crm/report";
import { maskEmail } from "@/lib/format";
import { getStore } from "@/lib/store";
import { runCrmNow } from "./actions";

const VIA: Record<string, string> = { frecuente: "Comprador frecuente", gasto: "Alto gasto", racha: "Racha de compras" };
const KIND: Record<string, string> = {
  bienvenida: "Bienvenida",
  aviso5: "Faltan 5 días",
  parecido: "Video parecido",
  perdida: "Perdió la etiqueta",
};
const usd = (n: number) => `US$ ${n.toLocaleString("es-AR", { maximumFractionDigits: 2 })}`;
const date = (ms: number | string) => new Date(ms).toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric" });

export default async function PerrosPage() {
  const store = getStore();
  const rate = Number((await store.getSetting("usd_ars_rate")) ?? 0) || 1450;
  const orders = await store.listPaidOrders();
  const perros = perroList(orders, rate);
  const months = monthlyReport(orders, rate);
  const messages = await store.listCrmMessages(15);
  const current = months.at(-1);
  const retained = months.filter((m) => m.retencion !== null);
  const avgRetention = retained.length ? Math.round(retained.reduce((s, m) => s + m.retencion!, 0) / retained.length) : null;

  return (
    <>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-4">
        <h1>«Perros» ({perros.length})</h1>
        <form action={runCrmNow}>
          <button className="btn btn-ghost">Revisar ahora</button>
        </form>
      </div>
      <p className="mb-10 max-w-[44rem] text-mute">
        Los mejores compradores. La etiqueta se gana y se pierde sola según sus compras; se revisa con cada compra y una
        vez por día.
      </p>

      <dl className="mb-12 grid max-w-[44rem] grid-cols-3 gap-5">
        <div>
          <dt className="text-mute">«Perros» hoy</dt>
          <dd className="text-2xl">{perros.length}</dd>
        </div>
        <div>
          <dt className="text-mute">Ingreso promedio por «Perro» (este mes)</dt>
          <dd className="text-2xl">{usd(current?.ingresoPromedioUsd ?? 0)}</dd>
        </div>
        <div>
          <dt className="text-mute">Retención promedio mensual</dt>
          <dd className="text-2xl">{avgRetention === null ? "—" : `${avgRetention}%`}</dd>
        </div>
      </dl>

      {perros.length === 0 ? (
        <p className="text-mute">Todavía no hay «Perros».</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[44rem] text-left">
            <thead className="text-mute">
              <tr className="border-b border-line">
                {["Fan", "Vía", "Días que le quedan", "Última compra", "Total gastado"].map((h) => (
                  <th key={h} className="py-2 pr-4 font-normal">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {perros.map((p) => (
                <tr key={p.email} className="border-b border-line">
                  <td className="py-2 pr-4">{p.email}</td>
                  <td className="py-2 pr-4 text-mute">{p.status.via ? VIA[p.status.via] : ""}</td>
                  <td className={`py-2 pr-4 tabular-nums ${p.status.diasRestantes <= 5 ? "text-[#ff8a7a]" : ""}`}>
                    {p.status.diasRestantes}
                  </td>
                  <td className="py-2 pr-4 text-mute tabular-nums">{date(p.ultimaCompra)}</td>
                  <td className="py-2 pr-4 tabular-nums">{usd(p.totalUsd)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <section className="mt-16 max-w-[44rem]">
        <h2>Por mes</h2>
        <table className="mt-4 w-full text-left">
          <thead className="text-mute">
            <tr className="border-b border-line">
              {["Mes", "«Perros» a fin de mes", "Ingreso promedio por «Perro»", "Retención"].map((h) => (
                <th key={h} className="py-2 pr-4 font-normal">
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {months.map((m) => (
              <tr key={m.mes} className="border-b border-line tabular-nums">
                <td className="py-2 pr-4">{m.mes}</td>
                <td className="py-2 pr-4">{m.perros}</td>
                <td className="py-2 pr-4">{usd(m.ingresoPromedioUsd)}</td>
                <td className="py-2 pr-4">{m.retencion === null ? "—" : `${m.retencion}%`}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="mt-2 text-[0.8rem] text-dim">
          Retención: de los «Perros» a fin del mes anterior, cuántos lo siguen siendo a fin de este mes. Las compras en
          pesos se cuentan en dólares con la cotización de Ajustes.
        </p>
      </section>

      <section className="mt-16 max-w-[44rem]">
        <h2>Mensajes automáticos</h2>
        <p className="mt-1 text-mute">
          Salen solos con plantillas fijas. Vista previa:{" "}
          {Object.entries(KIND).map(([k, label], i) => (
            <span key={k}>
              {i > 0 && " · "}
              <a href={`/admin/perros/plantilla/${k}`} className="link underline" target="_blank" rel="noreferrer">
                {label}
              </a>
            </span>
          ))}
        </p>
        {messages.length > 0 && (
          <ul className="mt-6 divide-y divide-line border-y border-line text-[0.85rem]">
            {messages.map((m) => (
              <li key={`${m.email}-${m.kind}-${m.ref}`} className="flex justify-between gap-4 py-2">
                <span>
                  {KIND[m.kind] ?? m.kind} <span className="text-dim">· {maskEmail(m.email)}</span>
                </span>
                <span className="text-mute tabular-nums">{date(m.sent_at)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

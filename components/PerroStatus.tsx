import { howToRecover } from "@/lib/crm/messages";
import type { FanStatus } from "@/lib/crm/rules";
import type { Dict, Locale } from "@/lib/i18n";

/** Estatus «Perro» del fan, en su biblioteca (disparador "el fan entra a su perfil"). */
export function PerroStatus({ status, t, locale }: { status: FanStatus; t: Dict; locale: Locale }) {
  if (status.activo) {
    const via = status.via ? t[`via_${status.via}` as "via_frecuente" | "via_gasto" | "via_racha"] : "";
    return (
      <section className="max-w-[34rem] rounded-2xl bg-tile p-5">
        <p className="flex flex-wrap items-baseline justify-between gap-x-6">
          <span className="font-medium">{t.perro_title}</span>
          <span>{t.perro_days.replace("{n}", String(status.diasRestantes))}</span>
        </p>
        <p className="mt-1 text-mute">{t.perro_via.replace("{via}", via)}</p>
        <p className="mt-4 text-[0.85rem] text-mute">{t.perro_benefits}</p>
      </section>
    );
  }
  return (
    <section className="max-w-[34rem] rounded-2xl bg-tile p-5">
      <p className="font-medium">{t.perro_not}</p>
      <p className="mt-1 text-[0.85rem] text-mute">{t.perro_how}</p>
      <p className="mt-3 text-[0.85rem]">{howToRecover(status, locale)}</p>
    </section>
  );
}

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { safeEqual } from "@/lib/crypto";
import { optOutToken } from "@/lib/crm/messages";
import { isEmail, normalizeEmail } from "@/lib/format";
import { getStore } from "@/lib/store";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Avisos", robots: { index: false }, referrer: "no-referrer" };

type Props = { searchParams: Promise<{ e?: string; t?: string; ok?: string }> };

/**
 * Baja de los avisos automáticos del CRM. El link del email lleva una firma; la baja se
 * confirma con un botón (así los antivirus que abren links no la disparan solos).
 */
export default async function OptOut({ searchParams }: Props) {
  const { e = "", t = "", ok } = await searchParams;
  const email = normalizeEmail(e);
  const valid = isEmail(email) && t.length > 0 && safeEqual(t, optOutToken(email));

  async function confirm() {
    "use server";
    if (!valid) return;
    await getStore().setCrmOptOut(email);
    redirect(`/avisos/baja?ok=1`);
  }

  return (
    <Shell>
      <main className="reveal grid grid-cols-1 px-4 pt-[18vh] md:grid-cols-12 md:px-5">
        <div className="max-w-[28rem] space-y-5 md:col-span-4 md:col-start-5">
          {ok ? (
            <p>Listo: no vas a recibir más avisos. Los emails de tus compras siguen llegando.</p>
          ) : valid ? (
            <>
              <h1>¿Dejar de recibir avisos?</h1>
              <p className="text-mute">
                No te vamos a mandar más avisos de estatus ni de videos nuevos a {email}. Los emails de tus compras siguen
                llegando.
              </p>
              <form action={confirm}>
                <button className="btn">Darme de baja</button>
              </form>
            </>
          ) : (
            <p className="text-mute">El link no es válido.</p>
          )}
        </div>
      </main>
    </Shell>
  );
}

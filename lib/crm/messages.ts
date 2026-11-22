import { hmacBase64Url } from "../crypto";
import { emailLayout, esc, type OutgoingEmail } from "../email";
import { env } from "../env";
import { videoTitle, type Locale } from "../i18n";
import type { Video } from "../types";
import { DAY, type FanStatus } from "./rules";

/** Plantillas fijas de los mensajes automáticos del CRM (es / en). */

export type MessageKind = "bienvenida" | "aviso5" | "parecido" | "perdida";

const VIA_LABEL: Record<Locale, Record<string, string>> = {
  es: { frecuente: "comprador frecuente", gasto: "alto gasto", racha: "racha de compras" },
  en: { frecuente: "frequent buyer", gasto: "top spender", racha: "buying streak" },
};

const fmtDate = (ms: number, locale: Locale) =>
  new Date(ms).toLocaleDateString(locale === "en" ? "en-US" : "es-AR", { day: "numeric", month: "long" });

export function optOutToken(email: string): string {
  return hmacBase64Url(env.sessionSecret, `crm-optout:${email}`);
}

export function optOutUrl(email: string): string {
  const q = new URLSearchParams({ e: email, t: optOutToken(email) });
  return `${env.siteUrl}/avisos/baja?${q}`;
}

function footer(email: string, locale: Locale): string {
  const text = locale === "en" ? "Don't want these notices?" : "¿No querés recibir estos avisos?";
  const link = locale === "en" ? "Unsubscribe" : "Darme de baja";
  return `${esc(text)} <a href="${esc(optOutUrl(email))}" style="color:#a3a3a3">${esc(link)}</a>.`;
}

const list = (videos: Video[], locale: Locale) =>
  videos.length
    ? `<br><br>${videos
        .map((v) => `· <a href="${esc(`${env.siteUrl}/v/${v.slug}`)}" style="color:#fff">${esc(videoTitle(v, locale))}</a>`)
        .join("<br>")}`
    : "";

/** Qué le falta para recuperar la etiqueta, en una frase (para el aviso de pérdida y el perfil). */
export function howToRecover(status: FanStatus, locale: Locale, now = Date.now()): string {
  const { frecuenteHasta, rachaFaltan, gastoFaltaUsd } = status.progreso;
  const usd = `US$ ${gastoFaltaUsd.toLocaleString(locale === "en" ? "en-US" : "es-AR")}`;
  if (locale === "en") {
    if (frecuenteHasta && frecuenteHasta > now) return `Buy one more video before ${fmtDate(frecuenteHasta, locale)}.`;
    if (rachaFaltan <= 2) return `Buy ${rachaFaltan} more video${rachaFaltan === 1 ? "" : "s"} in the next few days.`;
    return `Buy 2 videos less than 20 days apart (or spend ${usd} more).`;
  }
  if (frecuenteHasta && frecuenteHasta > now) return `Comprá un video más antes del ${fmtDate(frecuenteHasta, locale)}.`;
  if (rachaFaltan <= 2) return `Comprá ${rachaFaltan} video${rachaFaltan === 1 ? "" : "s"} más en los próximos días.`;
  return `Comprá 2 videos con menos de 20 días entre uno y otro (o sumá ${usd} en compras).`;
}

interface Ctx {
  email: string;
  locale: Locale;
  status: FanStatus;
  now: number;
}

export function buildCrmMessage(
  kind: MessageKind,
  { email, locale, status, now }: Ctx,
  extra: { suggested?: Video[]; video?: Video } = {},
): OutgoingEmail {
  const en = locale === "en";
  const days = status.diasRestantes;
  const via = status.via ? VIA_LABEL[locale][status.via] : "";
  const libraryUrl = `${env.siteUrl}/biblioteca`;
  const benefits = en
    ? "Early access: you can buy new videos 72 hours before everyone else.<br>Personal heads-up when something like what you buy comes out."
    : "Acceso anticipado: podés comprar los videos nuevos 72 horas antes que el resto.<br>Aviso personal cuando sale algo parecido a lo que comprás.";

  let subject: string;
  let title: string;
  let body: string;
  let cta: { label: string; url: string };

  switch (kind) {
    case "bienvenida":
      subject = en ? `You're now a «Perro» at ${env.siteName}` : `Ya sos «Perro» en ${env.siteName}`;
      title = en ? "Welcome to the «Perros»" : "Te damos la bienvenida a los «Perros»";
      body = en
        ? `You made it as a <strong style="color:#fff">${esc(via)}</strong>. Your benefits:<br><br>${benefits}<br><br>Your status lasts ${days} days and renews with your purchases.`
        : `Lo lograste por <strong style="color:#fff">${esc(via)}</strong>. Tus beneficios:<br><br>${benefits}<br><br>Tu estatus dura ${days} días y se renueva con tus compras.`;
      cta = { label: en ? "See my status" : "Ver mi estatus", url: libraryUrl };
      break;

    case "aviso5":
      subject = en ? `${days} days left as a «Perro»` : `Te quedan ${days} días como «Perro»`;
      title = en ? `${days} days left` : `Te quedan ${days} días`;
      body =
        (en
          ? `Your «Perro» status ends on ${fmtDate(status.vence ?? now + days * DAY, locale)}. A purchase keeps it going. Picked for you:`
          : `Tu estatus de «Perro» vence el ${fmtDate(status.vence ?? now + days * DAY, locale)}. Con una compra lo mantenés. Elegimos para vos:`) +
        list(extra.suggested ?? [], locale);
      cta = { label: en ? "Go to the shop" : "Ir a la tienda", url: env.siteUrl };
      break;

    case "parecido": {
      const v = extra.video!;
      const t = videoTitle(v, locale);
      subject = en ? `New: ${t}` : `Nuevo: ${t}`;
      title = en ? "Something you'll like just came out" : "Salió algo que te va a gustar";
      body = en
        ? `<strong style="color:#fff">${esc(t)}</strong> is similar to what you've bought. As a «Perro», you can get it now, 72 hours before everyone else.`
        : `<strong style="color:#fff">${esc(t)}</strong> se parece a lo que comprás. Como «Perro», lo podés comprar ya, 72 horas antes que el resto.`;
      cta = { label: en ? "Watch it first" : "Verlo primero", url: `${env.siteUrl}/v/${v.slug}` };
      break;
    }

    case "perdida":
      subject = en ? "Your «Perro» status ended" : "Terminó tu estatus de «Perro»";
      title = en ? "Want it back?" : "¿Lo querés recuperar?";
      body = esc(howToRecover(status, locale, now));
      cta = { label: en ? "Go to the shop" : "Ir a la tienda", url: env.siteUrl };
      break;
  }

  return {
    to: email,
    subject,
    html: emailLayout(title, body, cta, footer(email, locale)),
    text: `${title}\n\n${body.replace(/<br>/g, "\n").replace(/<[^>]+>/g, "")}\n\n${cta.label}: ${cta.url}\n\n${
      en ? "Unsubscribe" : "Darme de baja"
    }: ${optOutUrl(email)}`,
  };
}

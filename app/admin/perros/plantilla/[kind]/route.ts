import { NextResponse, type NextRequest } from "next/server";
import { buildCrmMessage, type MessageKind } from "@/lib/crm/messages";
import { computeStatus, DAY } from "@/lib/crm/rules";
import { getSessionEmail, isAdminEmail } from "@/lib/session";
import { getStore } from "@/lib/store";

const KINDS: MessageKind[] = ["bienvenida", "aviso5", "parecido", "perdida"];

/** Vista previa de una plantilla del CRM con datos de ejemplo (solo admin). */
export async function GET(req: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  if (!isAdminEmail(await getSessionEmail())) return new NextResponse("No autorizado", { status: 401 });
  const { kind } = await params;
  if (!KINDS.includes(kind as MessageKind)) return new NextResponse("No encontrado", { status: 404 });

  const now = Date.now();
  const videos = (await getStore().listPublishedVideos()).slice(0, 3);
  const purchases =
    kind === "perdida"
      ? [{ at: now - 40 * DAY, usd: 10, videoId: "a" }, { at: now - 30 * DAY, usd: 10, videoId: "b" }]
      : [{ at: now - 19 * DAY, usd: 10, videoId: "a" }, { at: now - 16 * DAY, usd: 10, videoId: "b" }];
  const status = computeStatus(purchases, now);
  const mail = buildCrmMessage(
    kind as MessageKind,
    { email: "fan@ejemplo.com", locale: req.nextUrl.searchParams.get("l") === "en" ? "en" : "es", status, now },
    { suggested: videos, video: videos[0] },
  );
  return new NextResponse(mail.html, { headers: { "Content-Type": "text/html; charset=utf-8", "X-Robots-Tag": "noindex" } });
}

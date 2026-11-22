import { NextResponse, type NextRequest } from "next/server";
import { safeEqual } from "@/lib/crypto";
import { evaluateAll } from "@/lib/crm/engine";

/**
 * Chequeo diario del CRM (vencimientos, aviso de "faltan 5 días", pérdidas).
 * Lo llama el programador de tareas del hosting (vercel.json) con
 * "Authorization: Bearer <CRON_SECRET>".
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  if (!secret || !safeEqual(auth, `Bearer ${secret}`)) return NextResponse.json({ ok: false }, { status: 401 });

  const results = await evaluateAll();
  const sent = results.flatMap((r) => r.sent);
  return NextResponse.json({
    ok: true,
    fans: results.length,
    perros: results.filter((r) => r.status.activo).length,
    mensajes: sent.length,
  });
}

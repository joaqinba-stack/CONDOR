"use server";

import { revalidatePath } from "next/cache";
import { evaluateAll } from "@/lib/crm/engine";
import { requireAdmin } from "@/lib/session";

/** "Revisar ahora": el mismo chequeo que corre una vez por día. */
export async function runCrmNow(): Promise<void> {
  await requireAdmin();
  await evaluateAll();
  revalidatePath("/admin/perros");
}

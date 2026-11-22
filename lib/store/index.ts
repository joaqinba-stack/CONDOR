import { env } from "../env";
import { seedCrmDemo } from "../crm/demo";
import { demoImages, demoVideos, DEMO_RATE } from "./fixtures";
import { MemoryStore } from "./memory";
import { SupabaseStore } from "./supabase";
import type { Store } from "./types";

export type { Store } from "./types";

const g = globalThis as unknown as { __condorStore?: Store };

export function getStore(): Store {
  if (g.__condorStore) return g.__condorStore;
  if (env.isDemo) {
    const mem = new MemoryStore(demoVideos, demoImages);
    mem.settings.set("usd_ars_rate", String(DEMO_RATE));
    // Compras de ejemplo para el CRM (solo demo). Sin esto, la pantalla de «Perros» queda vacía.
    if (process.env.CRM_DEMO !== "off") seedCrmDemo(mem);
    g.__condorStore = mem;
  } else {
    g.__condorStore = new SupabaseStore(env.supabaseUrl!, env.supabaseServiceKey!);
  }
  return g.__condorStore;
}

/** Solo para tests. */
export function setStoreForTests(store: Store | undefined) {
  g.__condorStore = store;
}

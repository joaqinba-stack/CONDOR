import type { Video } from "../types";

/**
 * Parecido entre un video y lo que compró un fan, por etiquetas en común.
 * Cuenta como parecido con 2 etiquetas en común, o con la mitad de las etiquetas del video.
 */
export function sharedTags(video: Video, bought: Video[]): number {
  const mine = new Set(bought.flatMap((v) => v.tags.map((t) => t.toLowerCase())));
  return video.tags.filter((t) => mine.has(t.toLowerCase())).length;
}

export function isSimilar(video: Video, bought: Video[]): boolean {
  if (video.tags.length === 0 || bought.length === 0) return false;
  const n = sharedTags(video, bought);
  return n >= 2 || n >= Math.ceil(video.tags.length / 2);
}

/** Videos sugeridos: los más parecidos a sus compras que todavía no compró. */
export function suggest(catalog: Video[], bought: Video[], limit = 3): Video[] {
  const owned = new Set(bought.map((v) => v.id));
  return catalog
    .filter((v) => !owned.has(v.id) && v.status === "publicado")
    .map((v) => ({ v, n: sharedTags(v, bought) }))
    .filter((x) => x.n > 0)
    .sort((a, b) => b.n - a.n || b.v.created_at.localeCompare(a.v.created_at))
    .slice(0, limit)
    .map((x) => x.v);
}

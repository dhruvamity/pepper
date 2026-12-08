/** Which announcements Home has to make. Pure, so it can be tested without a browser. */
import type { CatalogTrack } from "./types";
import { weekStart } from "./admin-metrics";

/** Songs added since Monday, newest first. */
export function uploadsThisWeek(tracks: readonly Pick<CatalogTrack, "id" | "createdAt">[], now: number): string[] {
  const from = weekStart(now);
  return tracks.filter((t) => t.createdAt >= from && t.createdAt <= now).sort((a, b) => b.createdAt - a.createdAt).map((t) => t.id);
}

export type PromoId = "salt-intro" | "salt-cosmos" | `uploads-${string}`;

export function homePromoIds({ salt, newSongs, now, dismissed }: { salt: boolean; newSongs: number; now: number; dismissed: readonly string[] }): PromoId[] {
  const ids: PromoId[] = salt ? ["salt-cosmos"] : [...(newSongs ? [`uploads-${new Date(weekStart(now)).toISOString().slice(0, 10)}` as const] : []), "salt-intro"];
  return ids.filter((id) => !dismissed.includes(id));
}

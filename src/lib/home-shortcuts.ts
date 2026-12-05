/**
 * The quick tiles at the top of Home, built in the browser from data Home already holds: likes,
 * what was played lately, today's mixes and the listener's playlists.
 */
import type { Shortcut } from "./types";
import { uniqueBy } from "./util";

export interface ShortcutInput {
  hasLikes: boolean;
  /** Albums of recently played songs, most recent first. */
  recentAlbumIds: string[];
  mixIds: string[];
  ownPlaylistIds: string[];
  savedPlaylistIds: string[];
  /** Used only when there is too little history to fill a row. */
  newestAlbumIds: string[];
}

const MIN = 4;
const MAX = 8;

export function homeShortcuts(input: ShortcutInput): Shortcut[] {
  const of = (type: Shortcut["type"], ids: string[], n: number): Shortcut[] => [...new Set(ids)].slice(0, n).map((id) => ({ type, id }));
  const list = uniqueBy(
    [
      ...(input.hasLikes ? [{ type: "liked" as const, id: "liked" }] : []),
      ...of("album", input.recentAlbumIds, 4),
      ...of("mix", input.mixIds, 2),
      ...of("playlist", input.ownPlaylistIds, 3),
      ...of("playlist", input.savedPlaylistIds, 2),
    ],
    (s) => `${s.type}:${s.id}`,
  );
  if (list.length >= MIN) return list.slice(0, MAX);
  const filler = of("album", input.newestAlbumIds.filter((id) => !input.recentAlbumIds.includes(id)), MIN - list.length);
  return [...list, ...filler];
}

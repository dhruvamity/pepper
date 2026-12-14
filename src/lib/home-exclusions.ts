import { shortPlaylistName } from "./playlist-names";
import type { Playlist } from "./types";

const SLEEP_PLAYLIST = "Sleep music for deep sleeping";
const fold = (name: string) => name.trim().replace(/\s+/g, " ").toLowerCase();
/** The stored name on the server, the short one in the browser. */
const NAMES = new Set([SLEEP_PLAYLIST, shortPlaylistName(SLEEP_PLAYLIST)].map(fold));

/** The sleep playlist: its hours of ambient tracks stay out of Home's other shelves. */
export function homeExcludedPlaylist(playlists: Iterable<Playlist> | undefined) {
  return [...(playlists ?? [])].find((playlist) => NAMES.has(fold(playlist.name)));
}

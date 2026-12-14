/**
 * What the operating system shows for Pepper: the Android media notification, the iOS lock screen,
 * the Mac's Now Playing entry (and anything that reads it, such as notch players and dictation apps).
 *
 * Chromium drops all of that as soon as a page has no loaded media, so the engine keeps the old
 * song's element loaded until the next one plays (see `handOver` in engine.tsx). This module only
 * describes the session, and only when something changes: every position update re-posts the
 * notification on Android.
 */
import type { CatalogTrack } from "@/lib/types";
import { mediaUrl } from "@/lib/util";

const session = () => (typeof navigator !== "undefined" && "mediaSession" in navigator ? navigator.mediaSession : null);

/** Safari on every Apple device, and every browser on iOS. */
export const isApple = () => typeof navigator !== "undefined" && navigator.vendor.startsWith("Apple");

/** iOS ignores volume set by a page, so songs can't be blended there. */
let volumeWorks: boolean | null = null;
export function canSetVolume() {
  if (volumeWorks === null) {
    const probe = new Audio();
    probe.volume = 0.5;
    volumeWorks = probe.volume === 0.5;
  }
  return volumeWorks;
}

/** Shown for songs without a cover, so the notification never falls back to a blank tile. */
const FALLBACK_ART = [
  { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
  { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
];

export function artworkFor(track: Pick<CatalogTrack, "cover">, base: string): MediaImage[] {
  const entry = (ref: string | undefined, sizes: string): MediaImage[] => {
    const url = mediaUrl(ref);
    return url ? [{ src: url, sizes, type: url.endsWith(".webp") ? "image/webp" : "image/jpeg" }] : [];
  };
  const art = [...entry(track.cover?.sm, "300x300"), ...entry(track.cover?.lg, "640x640")];
  return (art.length ? art : FALLBACK_ART).map((image) => ({ ...image, src: new URL(image.src, base).href }));
}

export function describeTrack(track: CatalogTrack) {
  const ms = session();
  if (!ms) return;
  ms.metadata = new MediaMetadata({
    title: track.title,
    artist: track.artists.map((a) => a.name).join(", "),
    album: track.album.title,
    artwork: artworkFor(track, location.origin),
  });
}

export function describePosition(durationSec: number, positionSec: number, rate: number) {
  const ms = session();
  if (!ms?.setPositionState || !Number.isFinite(durationSec) || durationSec <= 0) return;
  try {
    ms.setPositionState({ duration: durationSec, position: Math.min(Math.max(0, positionSec), durationSec), playbackRate: rate || 1 });
  } catch {
    /* the browser rejected an out-of-range value */
  }
}

export function describeState(state: MediaSessionPlaybackState) {
  const ms = session();
  if (ms) ms.playbackState = state;
}

/** Nothing is loaded any more: take the notification down. */
export function clearSession() {
  const ms = session();
  if (!ms) return;
  ms.metadata = null;
  ms.playbackState = "none";
  try {
    ms.setPositionState?.();
  } catch {
    /* unsupported */
  }
}

export interface SessionControls {
  play(): void;
  pause(): void;
  next(): void;
  prev(): void;
  seekTo(ms: number): void;
  seekBy(ms: number): void;
}

export function bindControls(controls: SessionControls) {
  const ms = session();
  if (!ms) return;
  const set = (action: MediaSessionAction, handler: MediaSessionActionHandler) => {
    try {
      ms.setActionHandler(action, handler);
    } catch {
      /* unsupported action */
    }
  };
  set("play", () => controls.play());
  set("pause", () => controls.pause());
  set("nexttrack", () => controls.next());
  set("previoustrack", () => controls.prev());
  set("seekto", (d) => d.seekTime != null && controls.seekTo(d.seekTime * 1000));
  // iOS swaps the lock screen's previous and next buttons for ±10 s when these two are set.
  if (isApple()) return;
  set("seekforward", (d) => controls.seekBy((d.seekOffset ?? 10) * 1000));
  set("seekbackward", (d) => controls.seekBy(-(d.seekOffset ?? 10) * 1000));
}

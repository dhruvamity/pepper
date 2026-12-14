"use client";

import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { useCatalog } from "@/lib/client/catalog";
import { useLibraryActions } from "@/lib/client/me";
import { useAppMode } from "@/lib/client/mode";
import { closePopOut, copyTheme, openPopOut, paintBubble, popOutKind, usePopOut, type BubbleArt } from "@/lib/client/player/pop-out";
import { bindShortcuts } from "@/lib/client/player/shortcuts";
import { usePlayer } from "@/lib/client/player/store";
import type { CatalogTrack } from "@/lib/types";
import { glowHue, mediaUrl } from "@/lib/util";
import { HeartIcon, PopOutIcon } from "../icons";
import { Plate } from "../kit/plate";
import { Cover } from "../ui/cover";
import { IconButton } from "../ui/play-button";
import { Marquee, SeekBar, TransportControls } from "./controls";

const artists = (t: CatalogTrack) => t.artists.map((a) => a.name).join(", ");
function bubbleArt(t: CatalogTrack): BubbleArt {
  const { position, duration } = usePlayer.getState();
  return { title: t.title, artists: artists(t), cover: mediaUrl(t.cover?.lg) || mediaUrl(t.cover?.sm) || "/icon-512.png", progress: duration > 0 ? position / duration : 0 };
}
const never = () => () => {};

/** Opens or closes the floating player. Hidden where the browser has no way to float one. */
export function PopOutButton({ track, size = 18, large }: { track: CatalogTrack | undefined; size?: number; large?: boolean }) {
  const kind = useSyncExternalStore(never, popOutKind, () => null);
  const open = usePopOut((s) => Boolean(s.win) || s.bubble);
  if (!kind) return null;
  return (
    <IconButton
      large={large}
      label={open ? "Close floating player" : "Floating player"}
      active={open}
      disabled={!track}
      onClick={() => (open ? closePopOut() : track && void openPopOut(bubbleArt(track)))}
    >
      <PopOutIcon size={size} filled={open} />
    </IconButton>
  );
}

/** Keeps the floating player showing the current song. Lives in the app shell. */
export function PopOutPlayer() {
  const { catalog } = useCatalog();
  const win = usePopOut((s) => s.win);
  const bubble = usePopOut((s) => s.bubble);
  const id = usePlayer((s) => s.currentId);
  const mode = useAppMode((s) => s.mode);
  const { isLiked, toggleLike } = useLibraryActions();
  const t = id ? catalog?.byId.get(id) : undefined;

  useEffect(() => {
    if (win) copyTheme(win.document);
  }, [win, mode]);
  useEffect(() => {
    if (win) return bindShortcuts(win);
  }, [win]);
  useEffect(() => {
    if (!bubble || !t) return;
    paintBubble(bubbleArt(t));
    const timer = setInterval(() => usePlayer.getState().playing && paintBubble(bubbleArt(t)), 1000);
    return () => clearInterval(timer);
  }, [bubble, t, mode]);
  // Signed out, or the app shell is gone: don't leave a dead window floating.
  useEffect(() => closePopOut, []);

  if (!win) return null;
  return createPortal(
    <div className="flex h-dvh items-center bg-chrome p-2">
      <Plate as="section" aria-label="Floating player" hue={t ? glowHue(t.cover?.color) : undefined} glow={0.4} className="flex h-full w-full flex-col justify-center gap-2 rounded-control px-3">
        {t ? (
          <div className="flex min-w-0 items-center gap-3">
            <Cover image={t.cover} className="h-12 w-12 shrink-0" />
            <div className="min-w-0 flex-1">
              <Marquee text={t.title} className="text-sm font-semibold leading-tight text-essential" />
              <div className="truncate text-xs text-subdued">{artists(t)}</div>
            </div>
            <IconButton label={isLiked(t.id) ? "Remove from Liked Songs" : "Save to Liked Songs"} onClick={() => toggleLike(t.id)} className={isLiked(t.id) ? "text-accent!" : undefined}>
              <HeartIcon filled={isLiked(t.id)} size={18} />
            </IconButton>
          </div>
        ) : (
          <p className="text-center text-sm text-subdued">Pick something to play in Pepper</p>
        )}
        <div className="flex flex-col items-center gap-1">
          <TransportControls />
          <SeekBar compact />
        </div>
      </Plate>
    </div>,
    win.document.body,
  );
}

"use client";

import { useRef, useState } from "react";
import { useCatalog } from "@/lib/client/catalog";
import { useLibraryActions } from "@/lib/client/me";
import { usePlayer } from "@/lib/client/player/store";
import { glowHue } from "@/lib/util";
import { HeartIcon, MoonIcon, PauseIcon, PlayIcon } from "../icons";
import { cx } from "../kit/cx";
import { Plate } from "../kit/plate";
import { Cover } from "../ui/cover";
import { Marquee } from "./controls";

const SWIPE = 72;

/** Phone mini player docked above the tab bar (tap to expand, swipe left or right to skip). */
export function MiniPlayer() {
  const { catalog } = useCatalog();
  const id = usePlayer((s) => s.currentId);
  const playing = usePlayer((s) => s.playing);
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => s.duration);
  const sleeping = usePlayer((s) => s.sleepAt !== null || s.sleepAfterTrack);
  const setView = usePlayer((s) => s.setView);
  const { isLiked, toggleLike } = useLibraryActions();
  const [dx, setDx] = useState(0);
  const [settling, setSettling] = useState(false);
  const drag = useRef<{ x: number; y: number; id: number; horizontal: boolean | null } | null>(null);
  const swiped = useRef(false);
  const t = id ? catalog?.byId.get(id) : undefined;
  if (!t) return null;
  const pct = duration > 0 ? (position / duration) * 100 : 0;
  const liked = isLiked(t.id);

  const onPointerDown = (e: React.PointerEvent) => {
    swiped.current = false;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId, horizontal: null };
    setSettling(false);
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const x = e.clientX - d.x;
    const y = e.clientY - d.y;
    if (d.horizontal === null) {
      if (Math.abs(x) < 6 && Math.abs(y) < 6) return;
      d.horizontal = Math.abs(x) > Math.abs(y);
      if (d.horizontal) e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (d.horizontal) setDx(Math.max(-140, Math.min(140, x)));
  };
  const finish = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    // A drag is never also a tap, whether or not it went far enough to skip.
    swiped.current = d.horizontal !== null;
    if (d.horizontal && e.type === "pointerup" && Math.abs(dx) >= SWIPE) {
      if (dx < 0) usePlayer.getState().next();
      else usePlayer.getState().prev();
    }
    setSettling(true);
    setDx(0);
  };
  return (
    <section aria-label="Mini player" className="px-2 md:hidden">
      <Plate float hue={glowHue(t.cover?.color)} glow={0.5} className="flex h-[var(--mini-player-h)] items-center gap-2.5 overflow-hidden rounded-control px-2">
        {/* The whole plate opens the player; Like and Play sit above this button. */}
        <button
          type="button"
          aria-label={`Now playing: ${t.title}. Open player, or swipe to skip`}
          onClick={() => {
            if (!swiped.current) setView("now");
            swiped.current = false;
          }}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={finish}
          onPointerCancel={finish}
          className="absolute! inset-0 touch-pan-y select-none rounded-control"
        />
        <div className={cx("pointer-events-none flex min-w-0 flex-1 items-center gap-2.5", settling && "transition-transform duration-200")} style={{ transform: `translateX(${dx}px)`, opacity: 1 - Math.min(0.6, Math.abs(dx) / 220) }}>
          <Cover image={t.cover} className="h-10 w-10 shrink-0" />
          <div className="min-w-0 flex-1">
            <Marquee text={t.subtitle ? `${t.title} · ${t.subtitle}` : t.title} className="text-[13px] font-semibold leading-tight text-essential" />
            <div className="flex min-w-0 items-center gap-1.5 text-xs leading-tight text-essential/70">
              {sleeping && <MoonIcon size={12} className="shrink-0 text-accent" aria-hidden={false} role="img" aria-label="Sleep timer on" />}
              <span className="truncate">{t.artists.map((a) => a.name).join(", ")}</span>
            </div>
          </div>
        </div>
        <button type="button" aria-label={liked ? "Remove from Liked Songs" : "Save to Liked Songs"} onClick={() => toggleLike(t.id)} className={cx("flex h-10 w-10 shrink-0 items-center justify-center rounded-full", liked ? "text-accent" : "text-essential")}>
          <HeartIcon filled={liked} size={22} />
        </button>
        <button type="button" aria-label={playing ? "Pause" : "Play"} onClick={() => usePlayer.getState().toggle()} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-essential">
          {playing ? <PauseIcon size={24} /> : <PlayIcon size={24} />}
        </button>
        <div aria-hidden className="pointer-events-none absolute inset-x-3 bottom-0 h-0.5 overflow-hidden rounded-full bg-sel">
          <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
        </div>
      </Plate>
    </section>
  );
}

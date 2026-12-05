"use client";

import { useCatalog } from "@/lib/client/catalog";
import { useLibraryActions } from "@/lib/client/me";
import { usePlayer } from "@/lib/client/player/store";
import { glowHue } from "@/lib/util";
import { HeartIcon, PauseIcon, PlayIcon } from "../icons";
import { cx } from "../kit/cx";
import { Plate } from "../kit/plate";
import { Cover } from "../ui/cover";
import { Marquee } from "./controls";

/** Phone mini player docked above the tab bar (tap to expand). */
export function MiniPlayer() {
  const { catalog } = useCatalog();
  const id = usePlayer((s) => s.currentId);
  const playing = usePlayer((s) => s.playing);
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => s.duration);
  const setView = usePlayer((s) => s.setView);
  const { isLiked, toggleLike } = useLibraryActions();
  const t = id ? catalog?.byId.get(id) : undefined;
  if (!t) return null;
  const pct = duration > 0 ? (position / duration) * 100 : 0;
  const liked = isLiked(t.id);
  return (
    <section aria-label="Mini player" className="px-2 md:hidden">
      <Plate float hue={glowHue(t.cover?.color)} glow={0.5} className="flex h-[var(--mini-player-h)] items-center gap-2.5 overflow-hidden rounded-control px-2">
        {/* The whole plate opens the player; Like and Play sit above this button. */}
        <button type="button" aria-label={`Now playing: ${t.title}. Open player`} onClick={() => setView("now")} className="absolute! inset-0 rounded-control" />
        <Cover image={t.cover} className="pointer-events-none h-10 w-10 shrink-0" />
        <div className="pointer-events-none min-w-0 flex-1">
          <Marquee text={t.subtitle ? `${t.title} · ${t.subtitle}` : t.title} className="text-[13px] font-semibold leading-tight text-essential" />
          <div className="truncate text-xs leading-tight text-essential/70">{t.artists.map((a) => a.name).join(", ")}</div>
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

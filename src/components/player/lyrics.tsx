"use client";

import { useEffect, useMemo, useRef } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/client/api";
import { usePlayer } from "@/lib/client/player/store";
import type { Lyrics } from "@/lib/types";
import { cx } from "../kit/cx";

export function useLyrics(trackId: string | null | undefined, enabled = true) {
  return useSWR<{ lyrics: Lyrics | null }>(trackId && enabled ? `/api/tracks/${trackId}` : null, fetcher, { revalidateOnFocus: false });
}

/** Synced lyrics follow playback (tap a line to jump there); plain lyrics just scroll. */
export function LyricsView({ trackId, lyrics, compact }: { trackId: string; lyrics: Lyrics; compact?: boolean }) {
  const isCurrent = usePlayer((s) => s.currentId === trackId);
  const position = usePlayer((s) => (s.currentId === trackId ? s.position : -1));
  const lines = lyrics.synced;
  const active = useMemo(() => {
    if (!lines?.length || position < 0) return -1;
    let lo = 0;
    let hi = lines.length - 1;
    let ans = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if (lines[mid].t <= position + 250) {
        ans = mid;
        lo = mid + 1;
      } else hi = mid - 1;
    }
    return ans;
  }, [lines, position]);

  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (active < 0 || !box.current) return;
    const el = box.current.querySelector<HTMLElement>(`[data-line="${active}"]`);
    if (!el) return;
    const parent = box.current;
    const top = el.offsetTop - parent.clientHeight / 3;
    parent.scrollTo({ top, behavior: "smooth" });
  }, [active]);

  if (!lines?.length) {
    return (
      <div className={cx("whitespace-pre-line font-display font-medium leading-relaxed text-essential", compact ? "max-h-72 overflow-hidden text-xl" : "h-full overflow-y-auto text-2xl")}>{lyrics.plain}</div>
    );
  }
  return (
    <div ref={box} className={cx("no-scrollbar relative overflow-y-auto", compact ? "max-h-80" : "h-full")} style={{ maskImage: compact ? "linear-gradient(black 80%, transparent)" : undefined }}>
      <div className="space-y-3 py-2">
        {lines.map((l, i) => (
          <button
            key={i}
            type="button"
            data-line={i}
            data-ow-hover="off"
            aria-current={i === active || undefined}
            onClick={() => isCurrent && usePlayer.getState().seek(l.t)}
            className={cx(
              "block w-full text-left font-display font-semibold leading-snug transition-[color,font-size] duration-300",
              i === active ? "text-essential" : i < active ? "text-essential/60 hover:text-essential" : "text-essential/50 hover:text-essential",
              compact ? (i === active ? "text-2xl" : "text-xl") : i === active ? "text-3xl sm:text-4xl" : "text-2xl sm:text-3xl",
            )}
          >
            {l.text || "♪"}
          </button>
        ))}
      </div>
      <p className="pt-6 text-xs text-essential/70">Lyrics {lyrics.source === "lrclib" ? "provided by LRCLIB" : "from the file tags"}</p>
    </div>
  );
}

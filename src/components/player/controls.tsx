"use client";

import { useEffect, useRef, useState } from "react";
import { usePlayer } from "@/lib/client/player/store";
import { formatDuration } from "@/lib/util";
import { NextIcon, PauseIcon, PlayIcon, PrevIcon, RepeatIcon, ShuffleIcon } from "../icons";
import { cx } from "../kit/cx";
import { IconButton } from "../ui/play-button";

export function SeekBar({ compact, thumb }: { compact?: boolean; thumb?: boolean }) {
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => s.duration);
  const seek = usePlayer((s) => s.seek);
  const [drag, setDrag] = useState<number | null>(null);
  const keyboardSeek = useRef(false);
  const awaitingPosition = useRef(false);
  const clearTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const value = drag ?? position;
  const pct = duration > 0 ? Math.min(100, (value / duration) * 100) : 0;
  useEffect(() => {
    if (!awaitingPosition.current || drag == null || Math.abs(position - drag) > 250) return;
    awaitingPosition.current = false;
    if (clearTimer.current) clearTimeout(clearTimer.current);
    clearTimer.current = null;
    setDrag(null);
  }, [position, drag]);
  useEffect(() => () => {
    if (clearTimer.current) clearTimeout(clearTimer.current);
  }, []);
  const clearPendingSeek = () => {
    keyboardSeek.current = false;
    awaitingPosition.current = false;
    if (clearTimer.current) clearTimeout(clearTimer.current);
    clearTimer.current = null;
    setDrag(null);
  };
  return (
    <div className={`flex w-full items-center gap-2 ${compact ? "" : "flex-col"}`}>
      {compact && <span className="w-10 text-right font-mono text-[11px] tabular-nums text-subdued">{formatDuration(value)}</span>}
      <input
        type="range"
        aria-label="Seek"
        min={0}
        max={Math.max(1, duration)}
        step={250}
        value={value}
        onChange={(e) => setDrag(Number(e.target.value))}
        onKeyDown={(e) => {
          if (["ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"].includes(e.key)) keyboardSeek.current = true;
        }}
        onPointerUp={() => {
          if (drag != null) seek(drag);
          clearPendingSeek();
        }}
        onKeyUp={() => {
          if (!keyboardSeek.current) return;
          keyboardSeek.current = false;
          if (drag != null) {
            seek(drag);
            awaitingPosition.current = true;
            if (clearTimer.current) clearTimeout(clearTimer.current);
            clearTimer.current = setTimeout(() => {
              awaitingPosition.current = false;
              clearTimer.current = null;
              setDrag(null);
            }, 2000);
          }
        }}
        onBlur={clearPendingSeek}
        className={`range ${thumb ? "always-thumb" : ""}`}
        style={{ "--pct": `${pct}%` } as React.CSSProperties}
      />
      {compact ? (
        <span className="w-10 font-mono text-[11px] tabular-nums text-subdued">{formatDuration(duration)}</span>
      ) : (
        <div className="flex w-full justify-between font-mono text-[11px] tabular-nums text-subdued">
          <span>{formatDuration(value)}</span>
          <span>{duration > 0 ? `-${formatDuration(Math.max(0, duration - value))}` : "0:00"}</span>
        </div>
      )}
    </div>
  );
}

export function TransportControls({ size = "md" }: { size?: "md" | "lg" }) {
  const playing = usePlayer((s) => s.playing);
  const buffering = usePlayer((s) => s.buffering);
  const shuffle = usePlayer((s) => s.shuffle);
  const repeat = usePlayer((s) => s.repeat);
  const hasTrack = usePlayer((s) => Boolean(s.currentId));
  const st = usePlayer.getState;
  const big = size === "lg";
  // On phones the full-screen player shows shuffle and repeat as pill toggles instead.
  const side = big ? "max-md:hidden" : undefined;
  return (
    <div className={cx("flex items-center", big ? "w-full justify-between max-md:justify-center max-md:gap-8" : "gap-3")}>
      <IconButton large={big} label={shuffle ? "Disable shuffle" : "Enable shuffle"} active={shuffle} onClick={() => st().setShuffle(!shuffle)} className={side}>
        <ShuffleIcon size={big ? 26 : 17} />
      </IconButton>
      <IconButton large={big} label="Previous" onClick={() => st().prev()} className="text-essential!">
        <PrevIcon size={big ? 32 : 17} />
      </IconButton>
      <button
        type="button"
        data-ow-hover="off"
        aria-label={playing ? "Pause" : "Play"}
        disabled={!hasTrack}
        onClick={() => st().toggle()}
        className={cx(
          "ow-press relative flex shrink-0 items-center justify-center rounded-full bg-accent text-on-accent hover:bg-accent-hover disabled:opacity-40",
          big ? "h-[72px] w-[72px]" : "h-9 w-9",
        )}
      >
        {playing ? <PauseIcon size={big ? 30 : 17} /> : <PlayIcon size={big ? 30 : 17} />}
        {buffering && playing && <span className="absolute -inset-1 animate-spin rounded-full border-2 border-transparent border-t-accent" />}
      </button>
      <IconButton large={big} label="Next" onClick={() => st().next()} className="text-essential!">
        <NextIcon size={big ? 32 : 17} />
      </IconButton>
      <IconButton large={big} label={repeat === "off" ? "Enable repeat" : repeat === "all" ? "Enable repeat one" : "Disable repeat"} active={repeat !== "off"} onClick={() => st().cycleRepeat()} className={side}>
        <RepeatIcon one={repeat === "one"} size={big ? 26 : 17} />
      </IconButton>
    </div>
  );
}

/** Horizontally scrolling text for long titles (pauses at both ends). */
export function Marquee({ text, className = "" }: { text: string; className?: string }) {
  const [el, setEl] = useState<HTMLDivElement | null>(null);
  const [overflow, setOverflow] = useState(0);
  useEffect(() => {
    if (!el) return;
    const measure = () => setOverflow(Math.max(0, el.scrollWidth - el.clientWidth));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [el, text]);
  return (
    <div ref={setEl} className={`overflow-hidden whitespace-nowrap ${className}`}>
      <span
        className="inline-block"
        style={
          overflow > 0
            ? { animation: `marquee ${Math.max(6, overflow / 20)}s ease-in-out 1.5s infinite alternate`, ["--marquee-x" as string]: `-${overflow + 8}px` }
            : undefined
        }
      >
        {text}
      </span>
      <style>{`@keyframes marquee { 0%, 15% { transform: translateX(0) } 85%, 100% { transform: translateX(var(--marquee-x)) } }`}</style>
    </div>
  );
}

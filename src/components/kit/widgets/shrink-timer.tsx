"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { PlayIcon, RetryIcon, StopIcon, TimerIcon } from "../../icons";
import { Button } from "../button";
import { mix } from "../color";
import { cx } from "../cx";
import { Plate } from "../plate";
import { Ruler, WidgetHead } from "../widget";

/** From the Components kit's Shrink Timer, driven by the player's sleep timer instead of its own clock. */
export const meta = {
  id: "charts-shrink-timer",
  name: "Shrink Timer",
  description: "A tall pill dial: pick the minutes, start, and watch the glowing shape shrink as time runs out.",
  notes: [
    "Arrow keys or the wheel move along the dial; tapping the selected minutes again starts it.",
    "The player owns the clock, so the timer keeps running while the sheet is closed.",
    "Pause is left out: the player's timer counts down in real time.",
  ],
} as const;

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export function ShrinkTimer({
  title,
  options,
  defaultMinutes,
  running,
  finished,
  onStart,
  onCancel,
  className,
}: {
  title: string;
  /** Minutes on the dial, shortest first. */
  options: readonly number[];
  defaultMinutes: number;
  /** The timer in progress, if any. */
  running: { remaining: number; totalMinutes: number; endsAt: number } | null;
  /** Minutes of the timer that just ran out. */
  finished: number | null;
  onStart: (minutes: number) => void;
  onCancel: () => void;
  className?: string;
}) {
  const [selected, setSelected] = useState(() => Math.max(0, options.indexOf(defaultMinutes)));
  const items = useRef<(HTMLButtonElement | null)[]>([]);
  const dial = useRef<HTMLDivElement>(null);
  const minutes = options[Math.min(selected, options.length - 1)];
  const phase = running ? "run" : finished !== null ? "done" : "pick";
  const left = running ? running.remaining : 0;
  const frac = running ? Math.min(1, left / Math.max(1, running.totalMinutes * 60)) : phase === "done" ? 0 : 1;

  // The wheel turns the dial; a passive listener could not stop the sheet from scrolling.
  useEffect(() => {
    const node = dial.current;
    if (!node || phase !== "pick") return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      setSelected((s) => Math.max(0, Math.min(options.length - 1, s + (event.deltaY > 0 ? 1 : -1))));
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, [phase, options.length]);

  const onKey = (event: KeyboardEvent, i: number) => {
    const step = event.key === "ArrowDown" ? 1 : event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = Math.max(0, Math.min(options.length - 1, i + step));
    setSelected(next);
    items.current[next]?.focus({ preventScroll: true });
  };

  const status = running ? `Pauses around ${new Date(running.endsAt).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : phase === "done" ? "Time is up, playback paused" : "Pick the minutes, then start";

  return (
    <Plate hue="var(--color-accent)" glow={phase === "done" ? 0.46 : running ? 0.32 : 0.14} className={cx("flex gap-4 p-4", className)}>
      <div ref={dial} className="relative h-[248px] w-[88px] shrink-0 overflow-hidden rounded-[30px] bg-chrome p-1.5 shadow-[inset_0_0_0_1px_var(--color-hair)]">
        {phase === "pick" && (
          <div role="listbox" aria-label="Minutes" className="flex h-full flex-col justify-center gap-1">
            {options.map((value, i) => {
              const on = i === selected;
              return (
                <button
                  key={value}
                  ref={(node) => {
                    items.current[i] = node;
                  }}
                  type="button"
                  role="option"
                  aria-selected={on}
                  aria-label={`${value} minutes`}
                  tabIndex={on ? 0 : -1}
                  onKeyDown={(event) => onKey(event, i)}
                  onClick={() => (on ? onStart(value) : setSelected(i))}
                  className={cx("num mx-1 h-9 rounded-full text-[15px]", on ? "bg-accent/15 text-essential shadow-[inset_0_0_0_2px_var(--color-accent)]" : "text-subdued")}
                >
                  {value}
                </button>
              );
            })}
          </div>
        )}
        {running && (
          <>
            <div aria-hidden className="absolute inset-x-1.5 bottom-10 top-1.5 flex items-end">
              <div
                className="min-h-6 w-full rounded-[24px] transition-[height] duration-1000 ease-linear motion-reduce:transition-none"
                style={{ height: `${frac * 100}%`, backgroundImage: `linear-gradient(180deg, ${mix("var(--color-accent)", 55, "white")}, var(--color-accent) 45%, ${mix("var(--color-accent)", 70, "black")})`, boxShadow: `0 0 28px -4px var(--color-accent)` }}
              />
            </div>
            <div aria-hidden className="num absolute inset-x-0 bottom-3 text-center text-base text-essential">
              {clock(left)}
            </div>
          </>
        )}
        {phase === "done" && (
          <div className="flex h-full animate-pop-in flex-col items-center justify-center gap-1 text-center">
            <span className="num text-3xl text-accent">{finished}</span>
            <span className="text-xs text-subdued">minutes done</span>
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col">
        <WidgetHead icon={<TimerIcon size={18} />} title={title} />
        <div className="num mt-4 text-[44px]" role="timer" aria-label={running ? `${clock(left)} left` : undefined}>
          {running ? clock(left) : phase === "done" ? "0:00" : `${minutes}:00`}
        </div>
        <p className="mt-2 min-h-9 text-[13px] text-subdued" aria-live="polite">
          {status}
        </p>
        <Ruler value={1 - frac} className={cx("mt-2 transition-opacity", phase === "pick" && "opacity-40")} />
        <div className="mt-auto pt-3">
          {running ? (
            <Button block onClick={onCancel} icon={<StopIcon size={14} />}>
              Cancel timer
            </Button>
          ) : phase === "done" ? (
            <div className="flex gap-2">
              <Button variant="primary" className="flex-1" onClick={() => onStart(minutes)} icon={<PlayIcon size={14} />}>
                Again
              </Button>
              <Button aria-label="Back to the dial" onClick={onCancel} icon={<RetryIcon size={14} />}>
                Reset
              </Button>
            </div>
          ) : (
            <Button variant="primary" block onClick={() => onStart(minutes)} icon={<PlayIcon size={14} />}>
              Start
            </Button>
          )}
        </div>
      </div>
    </Plate>
  );
}

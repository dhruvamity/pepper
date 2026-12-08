"use client";

import { useState, type ReactNode } from "react";
import { PauseIcon, PlayIcon, UsersIcon } from "../../icons";
import { mix } from "../color";
import { cx } from "../cx";
import { Plate } from "../plate";
import { WidgetHead } from "../widget";

/** From the Components kit's Live Visitors, shown as “Listening now”. */
export const meta = {
  id: "analytics-live-visitors",
  name: "Live Visitors",
  description: "A live count with a history of recent readings, who it counts, and a pause button.",
  notes: [
    "The simulated stream is gone: each new `reading` from the caller adds one bar.",
    "While paused the number, history and list stay frozen; readings that arrive are skipped, not queued.",
    "The history lasts as long as the widget is on screen.",
  ],
} as const;

const BARS = 36;

export interface LiveReading {
  /** Changes with every new reading, even when the value doesn't. */
  at: number;
  value: number;
  who: ReactNode;
}

export function LiveVisitors({ title, note, reading, className }: { title: string; note: string; reading: LiveReading; className?: string }) {
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState({ reading, history: [reading.value] });
  if (!paused && reading.at !== held.reading.at) setHeld({ reading, history: [...held.history, reading.value].slice(-BARS) });
  // Same reading, richer list (the catalog arrived): show the newer names.
  else if (!paused && reading.who !== held.reading.who) setHeld({ ...held, reading });
  const { history } = held;
  const now = held.reading.value;
  const peak = Math.max(1, ...history);

  return (
    <Plate as="section" className={cx("flex flex-col p-5", className)}>
      <WidgetHead
        icon={<UsersIcon size={20} />}
        title={title}
        right={
          <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? "Resume live updates" : "Pause live updates"} className="grid h-8 w-8 place-items-center rounded-full bg-well text-essential shadow-[inset_0_0_0_1px_var(--color-hair)]">
            {paused ? <PlayIcon size={14} /> : <PauseIcon size={14} />}
          </button>
        }
      />
      <div className="num mt-5 text-[56px]">{now.toLocaleString("en-US")}</div>
      <p className="mt-2 flex items-center gap-2 text-[13px] text-subdued">
        <span aria-hidden className="relative h-2 w-2 shrink-0">
          {!paused && now > 0 && <span className="absolute inset-0 animate-ping rounded-full bg-accent motion-reduce:animate-none" />}
          <span className={cx("absolute inset-0 rounded-full", paused || now === 0 ? "bg-muted" : "bg-accent")} />
        </span>
        {paused ? "Paused" : note}
      </p>
      <div aria-hidden className="mt-4 flex h-12 items-end gap-[3px]">
        {Array.from({ length: BARS }, (_, i) => {
          const value = history[history.length - BARS + i];
          const last = i === BARS - 1;
          return (
            <span
              key={i}
              className="flex-1 rounded-[2px] transition-[height] duration-500"
              style={value === undefined ? { height: 3, backgroundColor: "var(--color-tick)" } : { height: `${18 + (value / peak) * 82}%`, backgroundColor: last ? "var(--color-accent)" : mix("var(--color-accent)", 16 + (i / BARS) * 52, "var(--color-surface)") }}
            />
          );
        })}
      </div>
      <div className="mt-3 min-h-0">{held.reading.who}</div>
    </Plate>
  );
}

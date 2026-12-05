"use client";

import { useState, type ReactNode } from "react";
import { NEUTRAL, TUNE_KEYS, isTuned, targetBpm, type Tune } from "@/lib/recs/tune";
import { RetryIcon, SlidersIcon } from "../../icons";
import { Button } from "../button";
import { mix } from "../color";
import { cx } from "../cx";
import { Plate } from "../plate";
import { WidgetHead } from "../widget";

/** From the Components kit's Editor Sliders: three adjustments with a live preview and hold-to-compare. */
export const meta = {
  id: "controls-editor-sliders",
  name: "Editor Sliders",
  description: "Energy, tempo and familiarity sliders that steer autoplay, with a live preview and hold-to-compare.",
  notes: [
    "Each slider runs 0 to 100 and does nothing at 50. Double-click a slider to put it back.",
    "The photo preview and tint sliders are replaced by a list of the songs autoplay would pick.",
    "Hold Compare (pointer, or Space while it has focus) to see the picks without tuning.",
  ],
} as const;

const SLIDERS: Record<keyof Tune, { label: string; low: string; high: string; text: (v: number) => string }> = {
  energy: { label: "Energy", low: "Calm", high: "Intense", text: (v) => (v === 50 ? "Any" : `${v}%`) },
  tempo: { label: "Tempo", low: "Slow", high: "Fast", text: (v) => (v === 50 ? "Any" : `${targetBpm(v)} BPM`) },
  familiarity: { label: "Familiarity", low: "Discover", high: "Favourites", text: (v) => (v === 50 ? "Mixed" : v > 50 ? `${v}% favourites` : `${100 - v}% new`) },
};

export function MixTuner({
  title,
  value,
  onChange,
  preview,
  comparison,
  note,
  className,
}: {
  title: string;
  value: Tune;
  /** Called as a slider settles, not on every step of a drag. */
  onChange: (value: Tune) => void;
  preview: ReactNode;
  /** The same preview with the sliders in the middle. */
  comparison: ReactNode;
  note?: string;
  className?: string;
}) {
  const [draft, setDraft] = useState(value);
  const [saved, setSaved] = useState(value);
  const [compare, setCompare] = useState(false);
  if (TUNE_KEYS.some((key) => saved[key] !== value[key])) {
    setSaved(value);
    setDraft(value);
  }
  const commit = (next: Tune) => {
    setDraft(next);
    if (TUNE_KEYS.some((key) => next[key] !== value[key])) onChange(next);
  };
  const tuned = isTuned(value);

  return (
    <Plate as="section" hue="var(--color-accent)" glow={tuned ? 0.3 : 0.14} className={cx("p-5", className)}>
      <WidgetHead
        icon={<SlidersIcon size={18} />}
        title={title}
        sub={note}
        right={
          <Button size="sm" variant="ghost" disabled={!tuned} onClick={() => commit(NEUTRAL)} icon={<RetryIcon size={12} />}>
            Reset
          </Button>
        }
      />
      <div className="mt-4 grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          {TUNE_KEYS.map((key) => {
            const slider = SLIDERS[key];
            const v = draft[key];
            const end = () => commit(draft);
            return (
              <div key={key}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="eyebrow">{slider.label}</span>
                  <span className="meta text-[13px] text-essential">{slider.text(v)}</span>
                </div>
                <input
                  type="range"
                  aria-label={slider.label}
                  aria-valuetext={slider.text(v)}
                  min={0}
                  max={100}
                  step={5}
                  value={v}
                  onChange={(e) => setDraft({ ...draft, [key]: e.target.valueAsNumber })}
                  onPointerUp={end}
                  onKeyUp={end}
                  onBlur={end}
                  onDoubleClick={() => commit({ ...draft, [key]: 50 })}
                  className="range always-thumb mt-1"
                  style={{ "--pct": `${v}%`, "--fill": v === 50 ? mix("var(--color-essential)", 55) : "var(--color-accent)" } as React.CSSProperties}
                />
                <div aria-hidden className="flex justify-between text-[11px] text-subdued">
                  <span>{slider.low}</span>
                  <span>{slider.high}</span>
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex min-w-0 flex-col gap-2">
          <div className="flex items-center justify-between gap-3">
            <h3 className="eyebrow font-sans">{compare ? "Without tuning" : "Autoplay would pick"}</h3>
            <Button
              size="sm"
              disabled={!tuned}
              aria-pressed={compare}
              onPointerDown={() => setCompare(true)}
              onPointerUp={() => setCompare(false)}
              onPointerLeave={() => setCompare(false)}
              onPointerCancel={() => setCompare(false)}
              onKeyDown={(e) => {
                if (e.key === " " || e.key === "Enter") {
                  e.preventDefault();
                  setCompare(true);
                }
              }}
              onKeyUp={() => setCompare(false)}
              onBlur={() => setCompare(false)}
              className="touch-none select-none"
            >
              Hold to compare
            </Button>
          </div>
          <div aria-live="polite">{compare ? comparison : preview}</div>
        </div>
      </div>
    </Plate>
  );
}

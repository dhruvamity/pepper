"use client";

import { useState } from "react";
import { CheckIcon, TargetIcon } from "../../icons";
import { mix } from "../color";
import { cx } from "../cx";
import { Plate } from "../plate";
import { WidgetHead } from "../widget";

/** From the Components kit's Goal Rings: concentric tick rings in shades of the accent. */
export const meta = {
  id: "analytics-goal-rings",
  name: "Goal Rings",
  description: "Up to three goals as concentric tick rings in shades of one colour, with a focusable legend.",
  notes: ["Only the first three goals are drawn.", "A goal at or above its target lights its whole ring and gets a check in the legend."],
} as const;

export interface Goal {
  label: string;
  value: number;
  target: number;
  unit?: string;
}

const SIZE = 156;
const TICKS = 48;
const THICK = 10;
const SHADES = ["var(--color-accent)", mix("var(--color-accent)", 66, "var(--color-surface)"), mix("var(--color-accent)", 42, "var(--color-surface)")];
const at = (angle: number, radius: number) => [(SIZE / 2 + Math.cos(angle) * radius).toFixed(2), (SIZE / 2 + Math.sin(angle) * radius).toFixed(2)];

export function GoalRings({ title, goals, note, empty }: { title: string; goals: Goal[]; note?: string; empty?: string }) {
  const [hover, setHover] = useState<number | null>(null);
  const [pinned, setPinned] = useState<number | null>(null);
  const list = goals.slice(0, 3);
  const share = (g: Goal) => (g.target > 0 ? Math.max(0, g.value / g.target) : 0);
  const focus = hover ?? pinned;
  const shown = focus ?? 0;
  const average = list.length ? list.reduce((sum, g) => sum + Math.min(1, share(g)), 0) / list.length : 0;
  const met = list.filter((g) => share(g) >= 1).length;
  const value = (g: Goal, v: number) => `${v.toLocaleString()}${g.unit ? ` ${g.unit}` : ""}`;

  return (
    <Plate as="section" hue="var(--color-accent)" glow={0.08 + average * 0.26} className="p-5">
      <WidgetHead icon={<TargetIcon size={18} />} title={title} sub={note} right={list.length ? <span className="eyebrow">{met} of {list.length} met</span> : undefined} />
      {!list.length ? (
        <p className="mt-4 text-[13px] text-subdued">{empty}</p>
      ) : (
        <div className="mt-4 flex flex-wrap items-center justify-center gap-4">
          <div className="relative shrink-0" style={{ width: SIZE, height: SIZE }}>
            <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden>
              {list.map((g, i) => {
                const radius = SIZE / 2 - THICK / 2 - 2 - i * (THICK + 6);
                const lit = Math.round(Math.min(1, share(g)) * TICKS);
                return (
                  <g key={g.label} className="transition-opacity" opacity={focus !== null && focus !== i ? 0.3 : 1}>
                    {Array.from({ length: TICKS }, (_, j) => {
                      const angle = (j / TICKS) * Math.PI * 2 - Math.PI / 2;
                      const [x1, y1] = at(angle, radius - THICK / 2);
                      const [x2, y2] = at(angle, radius + THICK / 2);
                      return <line key={j} x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={2.6 - i * 0.35} strokeLinecap="round" style={{ stroke: j < lit ? SHADES[i] : "var(--color-tick)" }} />;
                    })}
                  </g>
                );
              })}
            </svg>
            <div aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center text-center">
              <span className="num text-2xl">{Math.round(share(list[shown]) * 100)}%</span>
            </div>
          </div>
          <ul className="min-w-0 flex-1 basis-40 space-y-1">
            {list.map((g, i) => (
              <li key={g.label}>
                <button
                  type="button"
                  aria-pressed={pinned === i}
                  onPointerEnter={() => setHover(i)}
                  onPointerLeave={() => setHover(null)}
                  onFocus={() => setHover(i)}
                  onBlur={() => setHover(null)}
                  onClick={() => setPinned(pinned === i ? null : i)}
                  className={cx("w-full rounded-control px-2.5 py-1.5 text-left", focus === i && "bg-well")}
                >
                  <span className="flex items-center gap-2 text-xs text-subdued">
                    <span aria-hidden className="h-2 w-2 shrink-0 rounded-[3px]" style={{ backgroundColor: SHADES[i] }} />
                    <span className="truncate">{g.label}</span>
                    {share(g) >= 1 && <CheckIcon size={13} className="ml-auto text-accent" aria-hidden={false} role="img" aria-label="Met" />}
                  </span>
                  <span className="meta mt-0.5 block text-sm text-essential">
                    {value(g, g.value)} <span className="text-xs text-subdued">/ {value(g, g.target)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Plate>
  );
}

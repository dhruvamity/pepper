"use client";

import { useId, useState, type KeyboardEvent } from "react";
import { ClockIcon } from "../../icons";
import { mix } from "../color";
import { cx } from "../cx";
import { Plate } from "../plate";

/** From the Components kit's Petal Chart, fed with real values. */
export const meta = {
  id: "charts-petal-chart",
  name: "Petal Chart",
  description: "Soft radial bar chart with rounded petals on ruler-ringed tracks; hover or use the arrow keys to focus a petal.",
  notes: [
    "Drawn for many petals (24 hours): gaps are narrower and values move from inside the petals to the readout below.",
    "A value of zero leaves its track empty.",
    "The chart is one focusable image: arrows step, Home and End jump, Escape clears.",
  ],
} as const;

const SIZE = 280;
const C = SIZE / 2;
const R0 = 22;
const R1 = 116;
const MARK_R = 129;

/** An annular sector whose sides are offset by half the gap, so neighbours stay parallel. */
function sector(a0: number, a1: number, r0: number, r1: number, gap: number) {
  const d = gap / 2;
  const pt = (a: number, off: number, r: number) => {
    const t = Math.sqrt(Math.max(0, r * r - off * off));
    return `${(C + t * Math.cos(a) - off * Math.sin(a)).toFixed(2)},${(C + t * Math.sin(a) + off * Math.cos(a)).toFixed(2)}`;
  };
  const large = a1 - a0 > Math.PI ? 1 : 0;
  return `M${pt(a0, d, r0)} L${pt(a0, d, r1)} A${r1},${r1} 0 ${large} 1 ${pt(a1, -d, r1)} L${pt(a1, -d, r0)} A${r0},${r0} 0 ${large} 0 ${pt(a0, d, r0)} Z`;
}

export function PetalChart({
  title,
  caption,
  values,
  labels,
  marks = {},
  unit,
  className,
}: {
  title: string;
  caption?: string;
  values: number[];
  /** The name of each petal, in the same order. */
  labels: string[];
  /** Short marks around the ring, by petal index. */
  marks?: Record<number, string>;
  /** What the values count, plural: "plays". */
  unit: string;
  className?: string;
}) {
  const [focus, setFocus] = useState<number | null>(null);
  const fill = useId();
  const n = Math.max(1, values.length);
  const total = values.reduce((a, b) => a + b, 0);
  const max = Math.max(1, ...values);
  const span = (2 * Math.PI) / n;
  const gap = n > 12 ? 5.5 : 11;
  const round = n > 12 ? 3 : 6;
  const start = (i: number) => -Math.PI / 2 - span / 2 + i * span;

  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (step) setFocus((f) => (f === null ? (step > 0 ? 0 : n - 1) : (f + step + n) % n));
    else if (event.key === "Home") setFocus(0);
    else if (event.key === "End") setFocus(n - 1);
    else if (event.key === "Escape") setFocus(null);
    else return;
    event.preventDefault();
  };

  return (
    <Plate as="section" hue="var(--color-accent)" glow={focus === null ? 0.18 : 0.28} className={cx("p-5", className)}>
      <div className="flex items-center gap-2">
        <ClockIcon size={20} className="text-accent" />
        <h2 className="text-[15px] font-semibold">{title}</h2>
      </div>
      {caption && <p className="mt-1 text-[13px] text-subdued">{caption}</p>}
      <svg
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="img"
        tabIndex={0}
        aria-label={`${title}: ${values.map((v, i) => `${labels[i]} ${v}`).join(", ")}`}
        onKeyDown={onKeyDown}
        onPointerLeave={() => setFocus(null)}
        onBlur={() => setFocus(null)}
        className="mx-auto mt-3 block w-full max-w-[300px] overflow-visible rounded-full"
      >
        <defs>
          <radialGradient id={fill} gradientUnits="userSpaceOnUse" cx={C} cy={C} r={R1}>
            <stop offset={R0 / R1} style={{ stopColor: mix("var(--color-accent)", 40) }} />
            <stop offset="1" style={{ stopColor: "var(--color-accent)" }} />
          </radialGradient>
        </defs>
        {[0.25, 0.5, 0.75, 1].map((k) => (
          <circle key={k} cx={C} cy={C} r={R0 + (R1 - R0) * k} fill="none" stroke="var(--color-tick)" strokeDasharray="1.2 5" />
        ))}
        {values.map((v, i) => {
          const a0 = start(i);
          const mid = a0 + span / 2;
          const r = R0 + (R1 - R0) * (0.25 + (0.75 * v) / max);
          const on = focus === i;
          return (
            <g key={i} onPointerEnter={() => setFocus(i)}>
              <path d={sector(a0, a0 + span, R0, R1, 1)} fill="var(--color-well)" />
              {v > 0 && (
                <g
                  className="pointer-events-none transition-[transform,opacity] duration-300"
                  style={{
                    transform: on ? `translate(${(Math.cos(mid) * 5).toFixed(1)}px, ${(Math.sin(mid) * 5).toFixed(1)}px)` : undefined,
                    opacity: focus === null || on ? 1 : 0.38,
                    filter: on ? `drop-shadow(0 3px 8px ${mix("var(--color-accent)", 65)})` : undefined,
                  }}
                >
                  <path
                    d={sector(a0, a0 + span, R0 + round / 2, r - round / 2, gap)}
                    fill={`url(#${fill})`}
                    stroke={`url(#${fill})`}
                    strokeWidth={round}
                    strokeLinejoin="round"
                    className="animate-petal"
                    style={{ transformOrigin: `${C}px ${C}px`, animationDelay: `${i * (n > 12 ? 20 : 50)}ms` }}
                  />
                </g>
              )}
            </g>
          );
        })}
        {Object.entries(marks).map(([i, mark]) => {
          const mid = start(Number(i)) + span / 2;
          return (
            <text key={i} x={C + MARK_R * Math.cos(mid)} y={C + MARK_R * Math.sin(mid)} textAnchor="middle" dominantBaseline="central" fill="var(--color-subdued)" className="font-mono text-[10px]" aria-hidden="true">
              {mark}
            </text>
          );
        })}
      </svg>
      <div aria-live="polite" className="mt-3 flex items-baseline justify-center gap-2">
        <span className="num text-[40px]">{focus === null ? total : values[focus]}</span>
        <span className="text-[13px] text-subdued">
          {focus === null ? (total === 1 ? unit.replace(/s$/, "") : unit) : `${labels[focus]} · ${total ? Math.round((values[focus] / total) * 100) : 0}%`}
        </span>
      </div>
    </Plate>
  );
}

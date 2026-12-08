"use client";

import { useId, useState, type ReactNode } from "react";
import { PulseIcon, TrendDownIcon, TrendUpIcon } from "../../icons";
import { Plate } from "../plate";
import { Chip, WidgetHead } from "../widget";

/** From the Components kit's Revenue Pulse, renamed Plays pulse: it counts plays, not money. */
export const meta = {
  id: "analytics-revenue-pulse",
  name: "Plays pulse",
  description: "A headline total with its change against the previous period, over an area chart you can scrub day by day.",
  notes: [
    "The caller supplies the change: it compares with the period before, not with the first half of this one.",
    "Hover or use the arrow keys on the chart to read single days; the headline shows that day meanwhile.",
    "A series with fewer than two points shows an empty state instead of a chart.",
  ],
} as const;

const W = 520;
const H = 140;

function smooth(points: [number, number][]) {
  return points.reduce((d, p, i, all) => {
    if (i === 0) return `M${p[0]},${p[1]}`;
    const before = all[i - 2] ?? all[i - 1];
    const prev = all[i - 1];
    const next = all[i + 1] ?? p;
    // Control points are clamped to the plot so a spike can't dip the curve below zero.
    const clamp = (y: number) => Math.min(H, Math.max(0, y));
    return `${d} C${prev[0] + (p[0] - before[0]) / 6},${clamp(prev[1] + (p[1] - before[1]) / 6)} ${p[0] - (next[0] - prev[0]) / 6},${clamp(p[1] - (next[1] - prev[1]) / 6)} ${p[0]},${p[1]}`;
  }, "");
}

export function PlaysPulse({
  title,
  points,
  unit = "plays",
  change,
  note,
  controls,
  className,
}: {
  title: string;
  /** Oldest first. */
  points: { label: string; value: number }[];
  unit?: string;
  /** Against the previous period, as a ratio; null when there is nothing to compare with. */
  change: number | null;
  /** Says what the change compares with, or why there is none. */
  note: string;
  controls?: ReactNode;
  className?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const gradient = `pulse-${useId().replace(/:/g, "")}`;
  const ok = points.length >= 2;
  const total = points.reduce((sum, p) => sum + p.value, 0);
  const at = hover !== null && hover < points.length ? hover : null;
  const top = Math.max(1, ...points.map((p) => p.value)) * 1.12;
  const xy = points.map((p, i): [number, number] => [(i / Math.max(1, points.length - 1)) * W, H - (p.value / top) * H]);
  const line = ok ? smooth(xy) : "";
  const pick = (i: number | null) => setHover(i === null ? null : Math.max(0, Math.min(points.length - 1, i)));
  const up = (change ?? 0) >= 0;
  const shown = at === null ? total : points[at].value;

  return (
    <Plate as="section" hue="var(--color-accent)" glow={at === null ? 0.22 : 0.34} grain className={`p-5 sm:p-6 ${className ?? ""}`}>
      <WidgetHead icon={<PulseIcon size={20} />} title={title} right={controls} />
      <div className="mt-5 flex flex-wrap items-end gap-3">
        <span className="num text-[52px]">{shown.toLocaleString("en-US")}</span>
        <span className="mb-1 text-sm text-subdued">{unit}</span>
        {at === null && change !== null && (
          <Chip tone={up ? "success" : "danger"} icon={up ? <TrendUpIcon size={14} /> : <TrendDownIcon size={14} />} className="mb-1">
            {up ? "+" : "−"}
            {Math.abs(change * 100).toFixed(Math.abs(change) >= 1 ? 0 : 1)}%
          </Chip>
        )}
      </div>
      <p className="mt-2 min-h-[18px] text-[13px] text-subdued">{at === null ? note : points[at].label}</p>
      <p className="sr-only" aria-live="polite">
        {at === null ? "" : `${points[at].label}: ${points[at].value.toLocaleString("en-US")} ${unit}`}
      </p>
      {ok ? (
        <>
          <div
            tabIndex={0}
            role="img"
            aria-label={`${title}: ${total.toLocaleString("en-US")} ${unit} from ${points[0].label} to ${points[points.length - 1].label}. Use the arrow keys to read single days.`}
            className="relative mt-4 cursor-crosshair rounded-control touch-pan-y"
            style={{ height: H }}
            onPointerMove={(e) => {
              const box = e.currentTarget.getBoundingClientRect();
              pick(Math.round(((e.clientX - box.left) / box.width) * (points.length - 1)));
            }}
            onPointerLeave={() => pick(null)}
            onBlur={() => pick(null)}
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault();
                const step = e.key === "ArrowLeft" ? -1 : 1;
                pick(at === null ? (step < 0 ? points.length - 1 : 0) : at + step);
              }
              if (e.key === "Escape") pick(null);
            }}
          >
            <svg aria-hidden viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="block w-full overflow-visible" style={{ height: H }}>
              <defs>
                <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" style={{ stopColor: "var(--color-accent)", stopOpacity: 0.34 }} />
                  <stop offset="1" style={{ stopColor: "var(--color-accent)", stopOpacity: 0 }} />
                </linearGradient>
              </defs>
              <path d={`${line} L${W},${H} L0,${H} Z`} fill={`url(#${gradient})`} />
              <path d={line} fill="none" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" style={{ stroke: "var(--color-accent)" }} />
              {at !== null && <line x1={xy[at][0]} x2={xy[at][0]} y1={xy[at][1]} y2={H} strokeDasharray="2 4" vectorEffect="non-scaling-stroke" style={{ stroke: "var(--color-accent)", strokeOpacity: 0.5 }} />}
            </svg>
            {at !== null && (
              <span aria-hidden className="pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent ring-2 ring-elevated" style={{ left: `${(xy[at][0] / W) * 100}%`, top: xy[at][1] }} />
            )}
          </div>
          <svg aria-hidden viewBox={`0 0 ${W} 14`} preserveAspectRatio="none" className="mt-1.5 block h-3.5 w-full">
            {points.map((p, i) => {
              const x = (i / (points.length - 1)) * W;
              const week = (points.length - 1 - i) % 7 === 0;
              return <line key={p.label} x1={x} x2={x} y1={i === at ? 0 : week ? 3 : 7} y2={14} strokeLinecap="round" vectorEffect="non-scaling-stroke" strokeWidth={i === at ? 2 : 1.4} style={{ stroke: i === at ? "var(--color-accent)" : "var(--color-tick)" }} />;
            })}
          </svg>
          <div className="eyebrow mt-2 flex justify-between">
            <span>{points[0].label}</span>
            <span>{points[points.length - 1].label}</span>
          </div>
        </>
      ) : (
        <p className="py-12 text-center text-[13px] text-subdued">Plays appear here once there are two days to draw.</p>
      )}
    </Plate>
  );
}

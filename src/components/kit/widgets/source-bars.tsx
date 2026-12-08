"use client";

import { useState } from "react";
import { StackIcon } from "../../icons";
import { Button } from "../button";
import { cx } from "../cx";
import { Plate } from "../plate";
import { WidgetHead } from "../widget";

/** From the Components kit's Token Usage, relabelled as plays by source. */
export const meta = {
  id: "ai-dev-token-usage",
  name: "Plays by source",
  description: "Daily plays stacked by where they came from, with a per-day readout, source toggles and a table.",
  notes: [
    "Spend, budget and projection are left out: plays cost nothing here.",
    "Hover or use the arrow keys on the chart to read a day; the legend then shows that day per source.",
    "Sources use separate validated series colours, not tints of the accent, so they stay apart for colour-blind readers.",
  ],
} as const;

export function SourceBars({ title, series, days }: { title: string; series: readonly { label: string; colour: string }[]; days: readonly { label: string; values: number[] }[] }) {
  const [hidden, setHidden] = useState<number[]>([]);
  const [hover, setHover] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const shown = days.map((d) => d.values.map((v, i) => (hidden.includes(i) ? 0 : v)));
  const sum = (row: number[]) => row.reduce((a, b) => a + b, 0);
  const peak = Math.max(1, ...shown.map(sum));
  const at = hover !== null && hover < days.length ? hover : null;
  const total = at === null ? shown.reduce((a, row) => a + sum(row), 0) : sum(shown[at]);
  const perSource = series.map((_, i) => (at === null ? days.reduce((a, d) => a + d.values[i], 0) : days[at].values[i]));
  const toggle = (i: number) => setHidden((h) => (h.includes(i) ? h.filter((x) => x !== i) : h.length < series.length - 1 ? [...h, i] : h));

  return (
    <Plate as="section" className="p-5">
      <WidgetHead
        icon={<StackIcon size={18} />}
        title={title}
        right={
          <Button size="sm" variant="ghost" onClick={() => setTable(!table)}>
            {table ? "Show bars" : "Source table"}
          </Button>
        }
      />
      <p className="mt-4 flex flex-wrap items-baseline gap-x-2.5" aria-live="polite">
        <span className="num text-4xl">{total.toLocaleString("en-US")}</span>
        <span className="text-[13px] text-subdued">
          {total === 1 ? "play" : "plays"} · {at === null ? `last ${days.length} days` : days[at].label}
        </span>
      </p>
      {table ? (
        <div tabIndex={0} role="region" aria-label={`${title} table`} className="scroll-area mt-3 max-h-64 overflow-auto">
          <table className="w-full text-left text-sm">
            <thead className="sticky top-0 bg-elevated">
              <tr className="eyebrow">
                <th className="py-2 pr-3 font-medium">Day</th>
                {series.map((s) => (
                  <th key={s.label} className="py-2 pl-3 text-right font-medium">{s.label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...days].reverse().map((d) => (
                <tr key={d.label} className="border-t border-hair">
                  <td className="whitespace-nowrap py-1.5 pr-3">{d.label}</td>
                  {d.values.map((v, i) => (
                    <td key={i} className="meta py-1.5 pl-3 text-right">{v}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div
          role="group"
          tabIndex={0}
          aria-label={`${title} by day. Use the left and right arrow keys to read a day.`}
          onKeyDown={(e) => {
            const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
            if (e.key === "Escape") setHover(null);
            if (!step) return;
            e.preventDefault();
            setHover(at === null ? days.length - 1 : Math.max(0, Math.min(days.length - 1, at + step)));
          }}
          onBlur={() => setHover(null)}
          onPointerLeave={() => setHover(null)}
          className={cx("mt-4 flex h-36 items-end rounded-cover", days.length > 45 ? "gap-px" : "gap-[3px]")}
        >
          {shown.map((row, i) => (
            <div key={days[i].label} aria-hidden onPointerEnter={() => setHover(i)} className={cx("flex h-full min-w-0 flex-1 flex-col-reverse gap-0.5 transition-opacity", at !== null && at !== i && "opacity-35")}>
              {row.map((v, s) => (v > 0 ? <span key={s} className="min-h-0.5 rounded-[2px]" style={{ height: `${(v / peak) * 100}%`, backgroundColor: series[s].colour }} /> : null))}
              {sum(row) === 0 && <span className="h-0.5 rounded-full bg-tick" />}
            </div>
          ))}
        </div>
      )}
      {days.length > 1 && !table && (
        <div aria-hidden className="meta mt-1.5 flex justify-between text-[11px] text-subdued">
          <span>{days[0].label}</span>
          <span>{days[days.length - 1].label}</span>
        </div>
      )}
      <div role="group" aria-label="Sources shown" className="mt-4 flex flex-wrap gap-1.5">
        {series.map((s, i) => {
          const on = !hidden.includes(i);
          return (
            <button key={s.label} type="button" aria-pressed={on} onClick={() => toggle(i)} className={cx("ow-tap flex min-h-8 items-center gap-2 rounded-full px-3 py-1 text-left text-xs font-semibold shadow-[inset_0_0_0_1px_var(--color-hair)]", on ? "bg-well text-essential" : "text-subdued")}>
              <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={on ? { backgroundColor: s.colour } : { boxShadow: "inset 0 0 0 1.5px var(--color-tick)" }} />
              {s.label}
              <span className="meta text-subdued">{perSource[i]}</span>
            </button>
          );
        })}
      </div>
    </Plate>
  );
}

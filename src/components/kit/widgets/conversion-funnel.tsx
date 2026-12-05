"use client";

import { useState } from "react";
import { FunnelIcon } from "../../icons";
import { mix } from "../color";
import { cx } from "../cx";
import { Plate } from "../plate";
import { Segmented } from "../segmented";
import { WidgetHead } from "../widget";

/** From the Components kit's Conversion Funnel, comparing recommended and chosen plays. */
export const meta = {
  id: "analytics-conversion-funnel",
  name: "Conversion Funnel",
  description: "Funnel stages as columns on a tick ruler, joined by drop-off ribbons, with step and overall conversion.",
  notes: [
    "Several groups share one frame; a switch picks which is drawn, and the line below compares them end to end.",
    "Each group keeps its own colour, whichever is on show.",
    "Column heights are relative to the first stage, so put the widest stage first.",
  ],
} as const;

export interface FunnelGroup {
  value: string;
  label: string;
  hue: string;
  stages: { label: string; value: number }[];
}

const W = 520;
const H = 150;
const BAR = 0.38;
const fmt = (n: number) => n.toLocaleString("en-US");
const share = (value: number, base: number) => (base > 0 ? (value / base) * 100 : 0);
const percent = (v: number) => `${v.toFixed(v > 0 && v < 10 ? 1 : 0)}%`;
const endToEnd = (group: FunnelGroup) => share(group.stages.at(-1)?.value ?? 0, group.stages[0]?.value ?? 0);

export function ConversionFunnel({ title, sub, groups, footer, className }: { title: string; sub?: string; groups: FunnelGroup[]; footer?: string; className?: string }) {
  const [picked, setPicked] = useState(groups[0]?.value ?? "");
  const [mode, setMode] = useState<"step" | "overall">("step");
  const [active, setActive] = useState<number | null>(null);
  const group = groups.find((g) => g.value === picked) ?? groups[0];
  if (!group) return null;
  const { stages, hue } = group;
  const top = Math.max(stages[0]?.value ?? 0, 1);
  const column = W / Math.max(1, stages.length);
  const bar = column * BAR;
  const y = (value: number) => H - Math.min(1, value / top) * (H - 6);
  const conversion = (i: number) => (i === 0 ? share(stages[0].value, stages[0].value) : share(stages[i].value, stages[mode === "step" ? i - 1 : 0].value));
  const empty = !stages[0]?.value;
  const at = active !== null && active < stages.length ? active : null;
  const hero = empty ? "—" : percent(at === null ? endToEnd(group) : conversion(at));
  const unit = empty ? "no plays yet" : at === null ? "end to end" : at === 0 ? "top of funnel" : `of ${stages[mode === "step" ? at - 1 : 0].label.toLowerCase()}`;

  return (
    <Plate as="section" className={cx("p-5", className)}>
      <WidgetHead icon={<FunnelIcon size={20} />} title={title} sub={sub} />
      <div className="mt-3 flex flex-wrap gap-2">
        <Segmented size="sm" label="Plays to draw" options={groups.map((g) => ({ value: g.value, label: g.label, icon: <span aria-hidden className="h-2 w-2 rounded-full" style={{ backgroundColor: g.hue }} /> }))} value={group.value} onChange={setPicked} />
        <Segmented size="sm" label="Conversion mode" options={[{ value: "step", label: "Step" }, { value: "overall", label: "Overall" }]} value={mode} onChange={setMode} className="ml-auto" />
      </div>
      <div className="mt-4 flex flex-wrap items-baseline gap-2.5">
        <span className="num text-[44px]">{hero}</span>
        <span className="text-sm text-subdued">{unit}</span>
      </div>
      <svg aria-hidden viewBox={`0 0 ${W} ${H}`} className="mt-4 block h-auto w-full overflow-visible" onPointerLeave={() => setActive(null)}>
        {stages.slice(0, -1).map((stage, i) => {
          const x1 = i * column + column / 2 + bar / 2;
          const x2 = (i + 1) * column + column / 2 - bar / 2;
          const next = stages[i + 1];
          return <path key={stage.label} d={`M${x1},${y(stage.value)} C${(x1 + x2) / 2},${y(stage.value)} ${(x1 + x2) / 2},${y(next.value)} ${x2},${y(next.value)} L${x2},${H} L${x1},${H} Z`} style={{ fill: mix(hue, at !== null && at !== i && at !== i + 1 ? 6 : 18) }} />;
        })}
        {stages.map((stage, i) => {
          const x = i * column + column / 2 - bar / 2;
          const top0 = y(stage.value);
          return (
            <g key={stage.label} onPointerEnter={() => setActive(i)}>
              <rect x={i * column} y={0} width={column} height={H} fill="transparent" />
              {Array.from({ length: Math.floor(top0 / 6) }, (_, t) => (
                <rect key={t} x={x} y={t * 6} width={bar} height={2} rx={1} style={{ fill: "var(--color-tick)" }} />
              ))}
              <rect x={x} y={top0} width={bar} height={H - top0} rx={Math.min(8, (H - top0) / 2)} style={{ fill: hue, opacity: at === null || at === i ? 1 : 0.45 }} />
            </g>
          );
        })}
      </svg>
      <div className="mt-3 grid" style={{ gridTemplateColumns: `repeat(${stages.length}, minmax(0, 1fr))` }}>
        {stages.map((stage, i) => (
          <button key={stage.label} type="button" onPointerEnter={() => setActive(i)} onPointerLeave={() => setActive(null)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} className="min-w-0 rounded-control px-1 py-1 text-center">
            <span className="block truncate text-xs text-subdued">{stage.label}</span>
            <span className="num mt-1 block text-lg">{fmt(stage.value)}</span>
            <span className="meta mt-0.5 block text-[11.5px] text-subdued">{empty ? "—" : percent(conversion(i))}</span>
          </button>
        ))}
      </div>
      <p className="mt-3 border-t border-hair pt-3 text-xs text-subdued">
        End to end: {groups.map((g) => `${g.label.toLowerCase()} ${g.stages[0]?.value ? percent(endToEnd(g)) : "—"}`).join(" · ")}
        {footer && <span className="mt-1 block">{footer}</span>}
      </p>
    </Plate>
  );
}

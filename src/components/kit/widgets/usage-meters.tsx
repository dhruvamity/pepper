"use client";

import { useState, type ReactNode } from "react";
import { GaugeIcon, WarningIcon } from "../../icons";
import { cx } from "../cx";
import { Plate } from "../plate";
import { Chip, Ruler, TONE, WidgetHead, type Tone } from "../widget";

/** From the Components kit's Usage Meters, fed with one meter per storage bucket. */
export const meta = {
  id: "charts-usage-meters",
  name: "Usage Meters",
  description: "Limits on ruled tracks that flag themselves near the limit and flip between used and remaining.",
  notes: [
    "A meter turns amber from `warnAt` and red at 100%. The header sums up how many need attention.",
    "Click a meter to switch between “used of limit” and “left”.",
    "A limit of 0 or less draws no track and shows the amount used; say what it means in `note`.",
  ],
} as const;

export interface UsageItem {
  id: string;
  label: string;
  /** Technical line under the label, such as a bucket name and object count. */
  detail?: ReactNode;
  used: number;
  limit: number;
  note?: string;
}

export function UsageMeters({ title, sub, items, warnAt = 0.85, format, action, className }: { title: string; sub?: string; items: UsageItem[]; /** 0 to 1. */ warnAt?: number; format: (value: number) => string; action?: ReactNode; className?: string }) {
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});
  const rows = items.map((item) => {
    const share = item.limit > 0 ? Math.max(0, item.used) / item.limit : 0;
    const state: "ok" | "near" | "full" = item.limit <= 0 ? "ok" : share >= 1 ? "full" : share > warnAt ? "near" : "ok";
    return { item, share, state };
  });
  const near = rows.filter((r) => r.state === "near").length;
  const full = rows.filter((r) => r.state === "full").length;
  const summary: { tone: Tone; text: string } = full ? { tone: "danger", text: `${full} full` } : near ? { tone: "warning", text: `${near} nearly full` } : { tone: "success", text: "Room to spare" };

  return (
    <Plate as="section" className={cx("p-5", className)}>
      <WidgetHead
        icon={<GaugeIcon size={20} />}
        title={title}
        sub={sub}
        right={
          <>
            {items.length > 0 && (
              <Chip tone={summary.tone} icon={full || near ? <WarningIcon size={12} /> : undefined}>
                {summary.text}
              </Chip>
            )}
            {action}
          </>
        }
      />
      {!items.length && <p className="py-6 text-[13px] text-subdued">No buckets configured.</p>}
      <ul className="mt-2">
        {rows.map(({ item, share, state }, i) => {
          const tone: Tone = state === "full" ? "danger" : state === "near" ? "warning" : "accent";
          const limited = item.limit > 0;
          const left = limited && flipped[item.id];
          const body = (
            <>
              <span className="flex items-center justify-between gap-3">
                <span className="truncate text-sm font-semibold">{item.label}</span>
                {state !== "ok" && (
                  <span className="eyebrow whitespace-nowrap" style={{ color: TONE[tone] }}>
                    {state === "full" ? "Full" : "Nearly full"}
                  </span>
                )}
              </span>
              {item.detail && <span className="meta mt-0.5 block truncate text-xs text-subdued">{item.detail}</span>}
              <span className="mt-2.5 flex items-baseline gap-2">
                <span className="num text-[28px]">{format(left ? Math.max(0, item.limit - item.used) : item.used)}</span>
                <span className="truncate text-[13px] text-subdued">{left ? "left" : limited ? `of ${format(item.limit)} used` : "used"}</span>
                {limited && (
                  <span className="meta ml-auto text-[13px]" style={{ color: state === "ok" ? "var(--color-subdued)" : TONE[tone] }}>
                    {Math.round(share * 100)}%
                  </span>
                )}
              </span>
              {limited && <Ruler value={share} hue={TONE[tone]} className="mt-3" />}
            </>
          );
          return (
            <li key={item.id} className={cx(i > 0 && "border-t border-hair")}>
              {limited ? (
                <button type="button" aria-pressed={Boolean(flipped[item.id])} onClick={() => setFlipped((f) => ({ ...f, [item.id]: !f[item.id] }))} className="block w-full rounded-control py-4 text-left">
                  {body}
                  <span className="sr-only">. Show {left ? "used" : "remaining"}</span>
                </button>
              ) : (
                <div className="py-4">{body}</div>
              )}
              {item.note && (
                <p className={cx("-mt-1 pb-3 text-xs", state === "ok" ? "text-subdued" : "font-semibold text-warning")}>{item.note}</p>
              )}
            </li>
          );
        })}
      </ul>
    </Plate>
  );
}

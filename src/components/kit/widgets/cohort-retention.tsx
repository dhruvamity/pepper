"use client";

import { useState } from "react";
import { averageRetention, type Cohort } from "@/lib/admin-metrics";
import { CalendarIcon } from "../../icons";
import { mix } from "../color";
import { cx } from "../cx";
import { Plate } from "../plate";
import { Segmented } from "../segmented";
import { WidgetHead } from "../widget";

/** From the Components kit's Cohort Retention, over listeners grouped by the week they joined. */
export const meta = {
  id: "analytics-cohort-retention",
  name: "Cohort Retention",
  description: "A triangular heatmap of who still listens each week after joining, as percentages or people.",
  notes: [
    "It is a real table, so screen readers read each cell against its cohort and week; the demo's own arrow-key grid is left out.",
    "The week in progress is outlined and left out of the average.",
  ],
} as const;

const date = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });

/** Two bands, so that the number on a cell always has a dark or a light ground to sit on. */
const cell = (share: number) =>
  share < 0.55
    ? { backgroundColor: mix("var(--color-accent)", Math.round(6 + share * 44), "var(--color-surface)"), color: "var(--color-essential)" }
    : { backgroundColor: mix("var(--color-accent)", Math.round(76 + (share - 0.55) * 53), "var(--color-surface)"), color: "var(--color-on-accent)" };

export function CohortRetention({ title, cohorts, weeks, note, loading }: { title: string; cohorts: readonly Cohort[]; weeks: number; note?: string; loading?: boolean }) {
  const [mode, setMode] = useState<"percent" | "people">("percent");
  const columns = Math.max(0, ...cohorts.map((c) => c.retention.length));
  const headline = [Math.min(4, weeks - 2), 3, 2, 1].map((week) => ({ week, value: averageRetention(cohorts, week) })).find((row) => row.week > 0 && row.value);

  return (
    <Plate as="section" hue="var(--color-accent)" glow={0.14} className="p-5">
      <WidgetHead
        icon={<CalendarIcon size={18} />}
        title={title}
        sub={note}
        right={
          <Segmented
            size="sm"
            label="Cell values"
            options={[
              { value: "percent", label: "Percent" },
              { value: "people", label: "People" },
            ]}
            value={mode}
            onChange={setMode}
          />
        }
      />
      {!cohorts.length ? (
        <p className="mt-4 text-[13px] text-subdued">{loading ? "Loading…" : `Nobody joined in the last ${weeks} weeks.`}</p>
      ) : (
        <>
          <p className="mt-4 flex flex-wrap items-baseline gap-x-2.5">
            {headline?.value ? (
              <>
                <span className="num text-4xl">{Math.round(headline.value.share * 100)}%</span>
                <span className="text-[13px] text-subdued">
                  still listening in week {headline.week}, across {headline.value.cohorts} cohort{headline.value.cohorts === 1 ? "" : "s"}
                </span>
              </>
            ) : (
              <span className="text-[13px] text-subdued">The first full week after joining hasn’t finished for anyone yet.</span>
            )}
          </p>
          <div tabIndex={0} role="region" aria-label={`${title} table`} className="scroll-area mt-4 overflow-x-auto">
            <table className="w-full border-separate border-spacing-1 text-left">
              <thead>
                <tr className="eyebrow">
                  <th className="pr-2 font-medium">Joined week of</th>
                  <th className="pr-2 font-medium">People</th>
                  {Array.from({ length: columns }, (_, w) => (
                    <th key={w} className="min-w-11 text-center font-medium">W{w}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cohorts.map((cohort) => (
                  <tr key={cohort.week}>
                    <th scope="row" className="whitespace-nowrap pr-2 text-[13px] font-medium">{date(cohort.week)}</th>
                    <td className="meta pr-2 text-xs text-subdued">{cohort.size}</td>
                    {Array.from({ length: columns }, (_, w) => {
                      const share = cohort.retention[w];
                      if (share === undefined) return <td key={w} className="text-center"><span aria-hidden className="mx-auto block h-0.5 w-2.5 rounded-full bg-tick" /></td>;
                      const current = w === cohort.retention.length - 1;
                      return (
                        <td key={w} className={cx("meta h-8 rounded-[6px] text-center text-[11px] font-semibold", current && "shadow-[inset_0_0_0_1.5px_var(--color-essential)]")} style={cell(share)}>
                          {mode === "percent" ? `${Math.round(share * 100)}%` : Math.round(share * cohort.size)}
                          {current && <span className="sr-only"> (week in progress)</span>}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Plate>
  );
}

"use client";

import { PulseIcon, RetryIcon } from "../../icons";
import { mix } from "../color";
import { cx } from "../cx";
import { Plate } from "../plate";
import { Chip, TONE, WidgetHead, type Tone } from "../widget";

/** From the Components kit's API Health, fed with real checks. */
export const meta = {
  id: "ai-dev-api-health",
  name: "API Health",
  description: "One row per backend with its recent checks as latency bars, the latest latency and a check-now button.",
  notes: [
    "The simulation and incident switch are gone. One button re-checks everything, because the health route checks all backends at once.",
    "Each bar is one check: its height is the latency; a full-height red bar is a failed check.",
    "A row with no checks is a backend this deployment doesn't use; `note` says what stands in.",
  ],
} as const;

const BARS = 30;

export interface HealthRow {
  id: string;
  name: string;
  /** Oldest first. Empty for an unused backend. */
  checks: { ok: boolean; ms: number }[];
  note?: string;
  error?: string;
}

type Status = "up" | "slow" | "down" | "idle";

const statusOf = (row: HealthRow, slowMs: number): Status => {
  const last = row.checks.at(-1);
  return !last ? "idle" : !last.ok ? "down" : last.ms > slowMs ? "slow" : "up";
};
const tones: Record<Status, Tone> = { up: "success", slow: "warning", down: "danger", idle: "quiet" };

export function ApiHealth({
  title,
  rows,
  problems = [],
  slowMs = 1500,
  unreachable,
  checking,
  onCheck,
  className,
}: {
  title: string;
  rows: HealthRow[];
  /** Settings that are wrong, shown under the rows. */
  problems?: { name: string; why: string }[];
  slowMs?: number;
  /** The health route itself didn't answer. */
  unreachable?: string;
  checking?: boolean;
  onCheck: () => void;
  className?: string;
}) {
  const statuses = rows.map((row) => statusOf(row, slowMs));
  const overall: { tone: Tone; label: string } = unreachable
    ? { tone: "danger", label: "Unreachable" }
    : statuses.includes("down")
      ? { tone: "danger", label: "Outage" }
      : statuses.includes("slow") || problems.length
        ? { tone: "warning", label: "Needs attention" }
        : statuses.includes("up")
          ? { tone: "success", label: "Operational" }
          : { tone: "quiet", label: rows.length ? "Local only" : "Checking…" };

  return (
    <Plate as="section" className={cx("p-5", className)}>
      <WidgetHead
        icon={<PulseIcon size={20} />}
        title={title}
        right={
          <>
            <Chip tone={overall.tone}>{overall.label}</Chip>
            <button type="button" aria-label="Check now" disabled={checking} onClick={onCheck} className="grid h-8 w-8 place-items-center rounded-full bg-well text-subdued shadow-[inset_0_0_0_1px_var(--color-hair)]">
              <RetryIcon size={14} className={checking ? "animate-spin motion-reduce:animate-none" : undefined} />
            </button>
          </>
        }
      />
      {unreachable && <p className="mt-3 break-words text-xs text-danger">{unreachable}</p>}
      <ul className="mt-2">
        {rows.map((row, i) => {
          const status = statuses[i];
          const last = row.checks.at(-1);
          const bars = row.checks.slice(-BARS);
          const peak = Math.max(1, ...bars.map((b) => b.ms)) * 1.15;
          const up = bars.length ? Math.round((bars.filter((b) => b.ok).length / bars.length) * 100) : null;
          return (
            <li key={row.id} className={cx("py-3", i > 0 && "border-t border-hair")}>
              <div className="flex min-w-0 items-center gap-2">
                <span className="meta min-w-0 truncate text-[12.5px]">{row.name}</span>
                {(status === "down" || status === "slow") && (
                  <span className="text-[11.5px] font-semibold" style={{ color: TONE[tones[status]] }}>
                    {status === "down" ? "Down" : "Slow"}
                  </span>
                )}
                <span className="meta ml-auto shrink-0 text-xs text-essential">{status === "idle" ? <span className="text-subdued">{row.note ?? "Not used"}</span> : status === "down" ? "—" : `${last!.ms} ms`}</span>
              </div>
              {status !== "idle" && (
                <div className="mt-2 flex items-center gap-2.5">
                  <div aria-hidden className="flex h-5 min-w-0 flex-1 items-end gap-[2px]">
                    {Array.from({ length: BARS }, (_, j) => {
                      const check = bars[bars.length - BARS + j];
                      if (!check) return <span key={j} className="h-[3px] flex-1 rounded-[1px] bg-tick" />;
                      const hue = TONE[!check.ok ? "danger" : check.ms > slowMs ? "warning" : "success"];
                      return <span key={j} className="flex-1 rounded-[2px]" style={{ height: check.ok ? `${Math.max(22, (check.ms / peak) * 100)}%` : "100%", backgroundColor: mix(hue, j === BARS - 1 ? 100 : 62) }} />;
                    })}
                  </div>
                  <span className="meta shrink-0 text-right text-[11px] text-subdued">
                    {up}% of {bars.length}
                  </span>
                </div>
              )}
              {status === "down" && row.error && <p className="meta mt-1.5 break-words text-[11px] text-danger">{row.error}</p>}
            </li>
          );
        })}
      </ul>
      {problems.length > 0 && (
        <ul className="mt-1 space-y-1 border-t border-hair pt-3 text-xs text-warning">
          {problems.map((p) => (
            <li key={p.name} className="break-words">
              <span className="meta">{p.name}</span>: {p.why}
            </li>
          ))}
        </ul>
      )}
    </Plate>
  );
}

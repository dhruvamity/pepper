import { CheckIcon, CloseIcon } from "../../icons";
import type { StageState } from "@/lib/admin-metrics";
import { cx } from "../cx";

/** From the Components kit's Deploy Pipeline, cut down to a stage strip inside each upload row. */
export const meta = {
  id: "ai-dev-deploy-pipeline",
  name: "Deploy Pipeline",
  description: "Stages that run in order, each marked waiting, running, done, failed or skipped.",
  notes: [
    "Timers, cancel, rollback and the failure picker are left out: the upload queue reports none of them.",
    "Only stages the queue reports are drawn. Lyrics and artist-photo lookups happen on the server during Save.",
  ],
} as const;

const WORD: Record<StageState, string> = { done: "done", work: "running", wait: "waiting", fail: "failed", skip: "skipped" };

export function PipelineStrip({ stages, label }: { stages: { name: string; state: StageState }[]; label: string }) {
  return (
    <ol aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1">
      {stages.map((stage) => (
        <li key={stage.name} className="min-w-0">
          <span
            aria-hidden
            className={cx(
              "block h-1 rounded-full",
              stage.state === "done" && "bg-accent",
              stage.state === "work" && "animate-pulse bg-accent/60 motion-reduce:animate-none",
              stage.state === "fail" && "bg-danger",
              (stage.state === "wait" || stage.state === "skip") && "bg-tick",
            )}
          />
          <span className={cx("mt-1.5 flex items-center gap-1 text-[11px]", stage.state === "fail" ? "text-danger" : stage.state === "work" ? "font-semibold text-essential" : "text-subdued", stage.state === "skip" && "line-through")}>
            {stage.state === "done" && <CheckIcon size={10} />}
            {stage.state === "fail" && <CloseIcon size={10} />}
            <span className="truncate">{stage.name}</span>
            <span className="sr-only">: {WORD[stage.state]}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

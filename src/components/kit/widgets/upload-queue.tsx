"use client";

import { useState, type ReactNode } from "react";
import { CheckCircleIcon, CloseIcon, UploadIcon } from "../../icons";
import { cx } from "../cx";
import { Plate } from "../plate";
import { Ruler, WidgetHead } from "../widget";
import { PipelineStrip } from "./deploy-pipeline";
import type { StageState } from "@/lib/admin-metrics";

/** From the Components kit's Upload Queue, driven by the caller's real queue. */
export const meta = {
  id: "notifications-upload-queue",
  name: "Upload Queue",
  description: "A drag-and-drop zone feeding a queue with per-file progress, retry, remove and an overall total.",
  notes: [
    "The simulation and sample files are gone: rows come from the caller and update in place by `id`.",
    "The overall figure is weighted by file size; failed files and duplicates are left out.",
    "There is no cancel: the queue can't abort an upload once the bytes are moving.",
    "The zone holds real buttons, so it is reachable by keyboard without being a button itself.",
  ],
} as const;

export function DropZone({ onFiles, title, hint, children }: { onFiles: (files: FileList) => void; title: string; hint: ReactNode; children: ReactNode }) {
  const [over, setOver] = useState(false);
  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        onFiles(e.dataTransfer.files);
      }}
      className={cx("rounded-card px-5 py-7 text-center transition-[background-color,box-shadow,scale] duration-200", over ? "scale-[1.01] bg-accent/10 shadow-[inset_0_0_0_1.5px_var(--color-accent)]" : "bg-well shadow-[inset_0_0_0_1.5px_var(--color-tick)]")}
    >
      <span aria-hidden className={cx("inline-grid h-11 w-11 place-items-center rounded-full bg-accent/15 text-accent transition-transform", over && "-translate-y-1")}>
        <UploadIcon size={20} />
      </span>
      <h2 className="mt-3 text-lg font-semibold">{over ? "Release to add" : title}</h2>
      <p className="mx-auto mt-1 max-w-md text-[13px] text-subdued">{hint}</p>
      <div className="mt-4 flex flex-wrap justify-center gap-2.5">{children}</div>
    </div>
  );
}

export interface QueueSummary {
  /** 0 to 1. */
  overall: number;
  size: string;
  totals: { label: string; value: number; danger?: boolean }[];
}

export function UploadQueue({ title, summary, zone, options, actions, children, className }: { title: string; summary: QueueSummary | null; zone: ReactNode; options?: ReactNode; actions?: ReactNode; children?: ReactNode; className?: string }) {
  const busy = summary?.totals.find((t) => t.label === "Uploading")?.value;
  return (
    <div className={cx("space-y-4", className)}>
      <Plate as="section" hue="var(--color-accent)" glow={busy ? 0.3 : 0.14} grain className="p-5 sm:p-6">
        <WidgetHead icon={<UploadIcon size={20} />} title={title} right={actions} />
        {summary && (
          <>
            <div className="mt-5 flex flex-wrap items-baseline gap-2.5">
              <span className="num text-[52px]">{Math.round(summary.overall * 100)}%</span>
              <span className="meta text-sm text-subdued">of {summary.size}</span>
            </div>
            <Ruler value={summary.overall} className="mt-3" />
            <dl className="mt-4 grid grid-cols-4 gap-2">
              {summary.totals.map((t) => (
                <div key={t.label} className="min-w-0">
                  <dt className="eyebrow truncate">{t.label}</dt>
                  <dd className={cx("num mt-1 text-2xl", t.danger && t.value > 0 && "text-danger")}>{t.value}</dd>
                </div>
              ))}
            </dl>
          </>
        )}
        <div className="mt-5">{zone}</div>
        {options && <div className="mt-4">{options}</div>}
      </Plate>
      {children}
    </div>
  );
}

export function UploadRow({
  art,
  name,
  detail,
  status,
  tone,
  progress,
  stages,
  tags,
  warnings,
  onRemove,
  actions,
  children,
}: {
  art: ReactNode;
  name: string;
  detail?: ReactNode;
  status: string;
  tone: "quiet" | "done" | "warning" | "danger";
  /** 0 to 1, while bytes are moving. */
  progress?: number;
  stages: { name: string; state: StageState }[];
  tags?: ReactNode;
  warnings?: string[];
  onRemove?: () => void;
  actions?: ReactNode;
  /** Shown under the row, for editing. */
  children?: ReactNode;
}) {
  return (
    <Plate as="li" className="flex flex-col overflow-hidden">
      <div className="flex gap-3 p-3.5 sm:gap-4 sm:p-4">
        {art}
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="truncate font-semibold">{name}</div>
              {detail}
            </div>
            {onRemove && (
              <button type="button" onClick={onRemove} aria-label={`Remove ${name} from queue`} className="grid h-[30px] w-[30px] shrink-0 place-items-center rounded-full bg-well text-subdued shadow-[inset_0_0_0_1px_var(--color-hair)]">
                <CloseIcon size={13} />
              </button>
            )}
          </div>
          {tags && <div className="mt-2 flex flex-wrap gap-1.5">{tags}</div>}
        </div>
      </div>
      <div className="px-3.5 sm:px-4">
        <PipelineStrip stages={stages} label={`Stages for ${name}`} />
        <p className={cx("mt-2 flex items-center gap-1.5 text-xs", tone === "done" ? "font-semibold text-success" : tone === "warning" ? "font-semibold text-warning" : tone === "danger" ? "font-semibold text-danger" : "text-subdued")}>
          {tone === "done" && <CheckCircleIcon size={14} />}
          <span className="min-w-0 break-words">{status}</span>
        </p>
        {progress !== undefined && <Ruler value={progress} height={5} className="mt-2" />}
        {warnings && warnings.length > 0 && (
          <ul className="mt-2 list-disc space-y-0.5 pl-4 text-xs text-warning">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        )}
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-end gap-2 p-3">{actions}</div>
      {children && <div className="border-t border-hair p-4">{children}</div>}
    </Plate>
  );
}

"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ArrowDownIcon, ListIcon, PauseIcon, PlayIcon, SearchIcon } from "../../icons";
import { mix } from "../color";
import { cx } from "../cx";
import { Plate } from "../plate";
import { TONE, WidgetHead, type Tone } from "../widget";

/** From the Components kit's Log Stream, fed with recent plays. */
export const meta = {
  id: "ai-dev-log-stream",
  name: "Log Stream",
  description: "A tail of structured lines with level and source filters, search, pause with a new-lines pill, smart auto-scroll and expandable detail.",
  notes: [
    "The simulation is gone: pass lines oldest first and append as they arrive.",
    "Pausing freezes the view; lines that arrive meanwhile are counted on a pill and appear when you resume.",
    "Scrolling up stops auto-scroll and shows “Jump to latest”.",
    "Click a line (or press Enter on it) to see its detail.",
  ],
} as const;

export interface LogLevel {
  value: string;
  label: string;
  tone: Tone;
}

export interface LogLine {
  id: string;
  /** Short time shown at the start of the line. */
  time: string;
  level: string;
  source: string;
  message: string;
  /** Extra fields shown when the line is open. */
  detail?: { k: string; v: ReactNode }[];
}

export function LogStream({ title, lines, levels, empty = "Waiting for lines…", className }: { title: string; /** Oldest first. */ lines: LogLine[]; levels: readonly LogLevel[]; empty?: string; className?: string }) {
  const [off, setOff] = useState<string[]>([]);
  const [source, setSource] = useState("");
  const [query, setQuery] = useState("");
  const [frozen, setFrozen] = useState<LogLine[] | null>(null);
  const [stick, setStick] = useState(true);
  const [open, setOpen] = useState<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const all = frozen ?? lines;
  const q = query.trim().toLowerCase();
  const sources = [...new Set(all.map((l) => l.source))].sort();
  const shown = all.filter((l) => !off.includes(l.level) && (!source || l.source === source) && (!q || `${l.source} ${l.message}`.toLowerCase().includes(q)));
  const known = new Set(frozen?.map((l) => l.id));
  const fresh = frozen ? lines.filter((l) => !known.has(l.id)).length : 0;
  const newest = shown.at(-1)?.id;

  useLayoutEffect(() => {
    if (stick && box.current) box.current.scrollTop = box.current.scrollHeight;
  }, [newest, shown.length, stick]);

  const pause = (on: boolean) => {
    setFrozen(on ? lines : null);
    if (!on) setStick(true);
  };

  return (
    <Plate as="section" className={cx("flex flex-col p-5", className)}>
      <WidgetHead
        icon={<ListIcon size={20} />}
        title={title}
        right={
          <span className={cx("inline-flex items-center gap-1.5 text-xs font-semibold", frozen ? "text-warning" : "text-subdued")}>
            <span aria-hidden className={cx("h-[7px] w-[7px] rounded-full", frozen ? "bg-warning" : "bg-accent")} />
            {frozen ? "Paused" : "Live"}
          </span>
        }
      />
      <div className="mt-4 flex gap-2">
        <label className="field flex h-9 min-w-0 flex-1 items-center gap-2 px-3 text-subdued">
          <SearchIcon size={14} />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Filter lines" aria-label="Filter lines" spellCheck={false} className="meta h-full min-w-0 flex-1 bg-transparent text-xs text-essential outline-none placeholder:text-subdued" />
        </label>
        <select value={source} onChange={(e) => setSource(e.target.value)} aria-label="Source" className="field h-9 w-32 shrink-0 px-2 text-xs">
          <option value="">All sources</option>
          {sources.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <button type="button" aria-pressed={Boolean(frozen)} onClick={() => pause(!frozen)} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-control bg-well px-3 text-xs font-semibold shadow-[inset_0_0_0_1px_var(--color-hair)]">
          {frozen ? <PlayIcon size={13} /> : <PauseIcon size={13} />}
          <span className="sr-only sm:not-sr-only">{frozen ? "Resume" : "Pause"}</span>
        </button>
      </div>
      <div role="group" aria-label="Outcomes" className="mt-2.5 flex flex-wrap gap-1.5">
        {levels.map((level) => {
          const on = !off.includes(level.value);
          return (
            <button
              key={level.value}
              type="button"
              aria-pressed={on}
              onClick={() => setOff((o) => (on ? [...o, level.value] : o.filter((v) => v !== level.value)))}
              className={cx("inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold shadow-[inset_0_0_0_1px_var(--color-hair)]", on ? "bg-sel text-essential" : "text-subdued")}
            >
              <span aria-hidden className="h-3 w-[3px] rounded-[2px]" style={{ backgroundColor: on ? TONE[level.tone] : "var(--color-tick)" }} />
              {level.label} <span className="meta text-subdued">{all.filter((l) => l.level === level.value).length}</span>
            </button>
          );
        })}
      </div>
      <div className="relative mt-3 overflow-hidden rounded-control bg-chrome shadow-[inset_0_0_0_1px_var(--color-hair)]">
        <div
          ref={box}
          onScroll={(e) => {
            const el = e.currentTarget;
            const atEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 10;
            if (atEnd !== stick) setStick(atEnd);
          }}
          className="scroll-area h-72 overflow-y-auto overflow-x-hidden py-1.5"
        >
          {shown.map((line) => {
            const level = levels.find((l) => l.value === line.level);
            const isOpen = open === line.id;
            return (
              <div key={line.id}>
                <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : line.id)} className={cx("grid w-full grid-cols-[auto_3px_minmax(0,1fr)] items-center gap-x-2.5 px-3 py-1 text-left", isOpen && "bg-well")}>
                  <span className="meta text-[11.5px] text-subdued">{line.time}</span>
                  <span aria-hidden className="h-3.5 rounded-[2px]" style={{ backgroundColor: TONE[level?.tone ?? "quiet"] }} />
                  <span className="meta truncate text-[11.5px]">
                    <span className="sr-only">{level?.label ?? line.level}, </span>
                    <span className="text-accent">{line.source}</span> {line.message}
                  </span>
                </button>
                {isOpen && (
                  <dl className="meta mx-3 my-1.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-0.5 rounded-control px-3 py-2 text-[11px]" style={{ backgroundColor: mix("white", 5) }}>
                    {[{ k: "Outcome", v: level?.label ?? line.level }, ...(line.detail ?? [])].map((d) => (
                      <div key={d.k} className="contents">
                        <dt className="text-subdued">{d.k}</dt>
                        <dd className="break-words">{d.v}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>
            );
          })}
          {!shown.length && <p className="px-4 py-24 text-center text-[13px] text-subdued">{all.length ? "No lines match these filters" : empty}</p>}
        </div>
        {(fresh > 0 || !stick) && (
          <button type="button" onClick={() => (frozen ? pause(false) : setStick(true))} className="absolute! bottom-3 left-1/2 inline-flex h-[30px] -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full bg-accent px-3 text-xs font-semibold text-on-accent shadow-float">
            <ArrowDownIcon size={12} />
            {fresh > 0 ? `${fresh} new line${fresh === 1 ? "" : "s"}` : "Jump to latest"}
          </button>
        )}
      </div>
      <p className="meta mt-2.5 text-[11.5px] text-subdued">
        {shown.length} of {all.length} lines
      </p>
    </Plate>
  );
}

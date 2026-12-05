"use client";

import { CheckIcon, ClockIcon, MinusIcon, PlayIcon, PlusIcon, StopIcon } from "../../icons";
import { Button } from "../button";
import { mix } from "../color";
import { cx } from "../cx";
import { Plate } from "../plate";
import { Chip, WidgetHead } from "../widget";

/** From the Components kit's Time Ring, filled by what was actually played rather than a hand-run stopwatch. */
export const meta = {
  id: "charts-time-ring",
  name: "Time Ring",
  description: "A tick ring that fills toward the daily focus goal, with the running focus session inside it.",
  notes: [
    "Minutes are measured from playback, so there is no knob to correct them and no reset.",
    "The inner arc is the current focus session; it pauses playback when it runs out.",
  ],
} as const;

const SIZE = 220;
const RADIUS = 88;
const TICKS = 60;
const INNER = 2 * Math.PI * 62;
const at = (angle: number, radius: number) => [(SIZE / 2 + Math.cos(angle) * radius).toFixed(2), (SIZE / 2 + Math.sin(angle) * radius).toFixed(2)];
const hhmm = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(Math.floor(minutes % 60)).padStart(2, "0")}`;
const spoken = (minutes: number) => {
  const whole = Math.round(minutes);
  if (whole < 60) return `${whole} min`;
  return whole % 60 ? `${Math.floor(whole / 60)} h ${whole % 60} min` : `${whole / 60} h`;
};

export function TimeRing({
  title,
  minutes,
  goal,
  onGoalChange,
  step = 30,
  range = [30, 480],
  session,
  sessionMinutes = 25,
  onStart,
  onStop,
  canStart = true,
  className,
}: {
  title: string;
  /** Minutes listened today. */
  minutes: number;
  /** Daily goal in minutes. */
  goal: number;
  onGoalChange: (goal: number) => void;
  step?: number;
  range?: readonly [number, number];
  session: { remaining: number; totalMinutes: number } | null;
  sessionMinutes?: number;
  onStart: () => void;
  onStop: () => void;
  canStart?: boolean;
  className?: string;
}) {
  const share = Math.min(1, minutes / Math.max(1, goal));
  const lit = Math.round(share * TICKS);
  const met = minutes >= goal;
  const done = session ? 1 - session.remaining / Math.max(1, session.totalMinutes * 60) : 0;
  const left = session ? `${Math.floor(session.remaining / 60)}:${String(session.remaining % 60).padStart(2, "0")}` : "";

  return (
    <Plate as="section" hue="var(--color-accent)" glow={met ? 0.4 : session ? 0.32 : 0.18} grain className={cx("p-5", className)}>
      <WidgetHead
        icon={<ClockIcon size={18} />}
        title={title}
        right={
          met ? (
            <Chip tone="success" icon={<CheckIcon size={12} />}>
              Goal met
            </Chip>
          ) : (
            <span className="meta text-xs text-subdued">Goal {spoken(goal)}</span>
          )
        }
      />
      <div className="flex flex-wrap items-center justify-center gap-x-8 gap-y-3">
        <svg viewBox={`0 0 ${SIZE} ${SIZE}`} role="img" aria-label={`${spoken(minutes)} listened today of a ${spoken(goal)} goal`} className="w-full max-w-[212px]">
          {Array.from({ length: TICKS }, (_, i) => {
            const angle = (i / TICKS) * Math.PI * 2 - Math.PI / 2;
            const major = i % 5 === 0;
            const [x1, y1] = at(angle, RADIUS - (major ? 8 : 4));
            const [x2, y2] = at(angle, RADIUS + (major ? 14 : 10));
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} strokeWidth={major ? 2.4 : 1.6} strokeLinecap="round" opacity={i < lit ? 0.35 + 0.65 * (i / Math.max(1, lit)) : 1} style={{ stroke: i < lit ? "var(--color-accent)" : "var(--color-tick)" }} />;
          })}
          <circle cx={SIZE / 2} cy={SIZE / 2} r={62} strokeWidth={3} style={{ fill: "var(--color-well)", stroke: "var(--color-hair)" }} />
          {session && (
            <circle
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={62}
              fill="none"
              strokeWidth={3}
              strokeLinecap="round"
              strokeDasharray={`${done * INNER} ${INNER}`}
              transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
              className="transition-[stroke-dasharray] duration-1000 ease-linear motion-reduce:transition-none"
              style={{ stroke: mix("var(--color-accent)", 60, "white") }}
            />
          )}
          <text x={SIZE / 2} y={SIZE / 2 + 6} textAnchor="middle" className="num" style={{ fontSize: 36, fill: "var(--color-essential)" }}>
            {hhmm(minutes)}
          </text>
          <text x={SIZE / 2} y={SIZE / 2 + 28} textAnchor="middle" style={{ fontSize: 11, fill: "var(--color-subdued)" }}>
            today
          </text>
        </svg>
        <div className="flex min-w-0 flex-1 basis-56 flex-col gap-3">
          <p className="text-[13px] text-subdued" aria-live="polite">
            {session ? `Focus session: ${left} left` : met ? "Today's goal is done." : `${spoken(goal - minutes)} to today's goal.`}
          </p>
          {session ? (
            <Button onClick={onStop} icon={<StopIcon size={14} />}>
              End session
            </Button>
          ) : (
            <Button variant="primary" disabled={!canStart} onClick={onStart} icon={<PlayIcon size={14} />}>
              Start {sessionMinutes} min focus
            </Button>
          )}
          <div role="group" aria-label="Daily goal" className="flex items-center justify-between gap-2 rounded-full bg-well p-1 pl-4 shadow-[inset_0_0_0_1px_var(--color-hair)]">
            <span className="text-[13px] font-semibold">Daily goal</span>
            <span className="flex items-center gap-1">
              <button type="button" aria-label="Lower the goal" disabled={goal <= range[0]} onClick={() => onGoalChange(Math.max(range[0], goal - step))} className="ow-tap grid h-8 w-8 place-items-center rounded-full bg-sel disabled:opacity-40">
                <MinusIcon size={14} />
              </button>
              <span className="meta w-16 text-center text-xs">{spoken(goal)}</span>
              <button type="button" aria-label="Raise the goal" disabled={goal >= range[1]} onClick={() => onGoalChange(Math.min(range[1], goal + step))} className="ow-tap grid h-8 w-8 place-items-center rounded-full bg-sel disabled:opacity-40">
                <PlusIcon size={14} />
              </button>
            </span>
          </div>
        </div>
      </div>
    </Plate>
  );
}

/** A listener's own days: what today holds, and what an ordinary day looks like. */
import type { UserTaste } from "../types";
import { DAY } from "./score";

/** Calendar date at the listener's clock. `tz` is Date#getTimezoneOffset, in minutes. */
export function localDay(at: number, tz = 0): string {
  return new Date(at - tz * 60_000).toISOString().slice(0, 10);
}

export interface DayTotals {
  minutes: number;
  plays: number;
  completes: number;
}

export interface ListeningDays {
  today: DayTotals;
  /** Mean of the earlier days that had any listening; null until there is one. */
  average: DayTotals | null;
  activeDays: number;
}

export function listeningDays(days: UserTaste["days"], now: number, tz = 0, lookback = 14): ListeningDays {
  const totals = (key: string): DayTotals => {
    const d = days?.[key];
    return { minutes: Math.round((d?.ms ?? 0) / 60_000), plays: d?.plays ?? 0, completes: d?.completes ?? 0 };
  };
  const earlier = Array.from({ length: lookback }, (_, i) => days?.[localDay(now - (i + 1) * DAY, tz)]).filter((d) => (d?.ms ?? 0) > 0);
  const mean = (pick: (d: NonNullable<(typeof earlier)[number]>) => number) => earlier.reduce((sum, d) => sum + pick(d!), 0) / earlier.length;
  return {
    today: totals(localDay(now, tz)),
    average: earlier.length
      ? { minutes: Math.round(mean((d) => d.ms ?? 0) / 60_000), plays: Math.round(mean((d) => d.plays ?? 0)), completes: Math.round(mean((d) => d.completes ?? 0)) }
      : null,
    activeDays: earlier.length,
  };
}

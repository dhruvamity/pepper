import { describe, expect, it } from "vitest";
import { listeningDays, localDay } from "@/lib/analytics/days";
import { buildPlayUpdate } from "@/lib/analytics/score";
import type { PlayEvent } from "@/lib/types";

const now = Date.UTC(2026, 11, 5, 20, 0);
const minutes = (n: number) => n * 60_000;

describe("a listener's days", () => {
  it("dates a play by the listener's own clock", () => {
    // India is UTC+5:30, so getTimezoneOffset is -330: 20:00 UTC is already the next day.
    expect(localDay(now, -330)).toBe("2026-12-06");
    expect(localDay(now, 0)).toBe("2026-12-05");
    const event = { at: now, tz: -330, outcome: "complete", weight: 1, listenedMs: 1000, durationMs: 1000, trackId: "t", source: { type: "album" } } as PlayEvent;
    expect(buildPlayUpdate(event, undefined, false).localDay).toBe("2026-12-06");
  });

  it("averages only the earlier days that had listening", () => {
    const days = {
      "2026-12-05": { ms: minutes(30), plays: 8, completes: 6 },
      "2026-12-04": { ms: minutes(20), plays: 4, completes: 2 },
      "2026-12-01": { ms: minutes(40), plays: 10, completes: 8 },
      "2026-10-01": { ms: minutes(500), plays: 99, completes: 99 },
    };
    expect(listeningDays(days, now)).toEqual({ today: { minutes: 30, plays: 8, completes: 6 }, average: { minutes: 30, plays: 7, completes: 5 }, activeDays: 2 });
  });

  it("has no average before there is a second day", () => {
    expect(listeningDays(undefined, now)).toEqual({ today: { minutes: 0, plays: 0, completes: 0 }, average: null, activeDays: 0 });
  });
});

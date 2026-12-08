import { describe, expect, it } from "vitest";
import { averageRetention, backendRows, groupSources, periodChange, queueTotals, recentListeners, retentionCohorts, settingProblems, uploadStages, weekStart, type HealthReport } from "../src/lib/admin-metrics";

const days = (...plays: number[]) => plays.map((p) => ({ plays: p }));

describe("periodChange", () => {
  it("compares the last period with the one before it", () => {
    expect(periodChange(days(9, 1, 1, 2, 2), 2)).toEqual({ previous: 2, ratio: 1 });
  });
  it("gives no ratio when the earlier period was silent", () => {
    expect(periodChange(days(0, 0, 3, 4), 2)).toEqual({ previous: 0, ratio: null });
  });
  it("gives nothing when the series is too short", () => {
    expect(periodChange(days(1, 2, 3), 2)).toBeNull();
    expect(periodChange(undefined, 7)).toBeNull();
  });
});

describe("recentListeners", () => {
  it("keeps one fresh entry per person, newest first", () => {
    const events = [
      { user: "a", at: 100 },
      { user: "b", at: 950 },
      { user: "a", at: 900 },
      { user: "c", at: 10 },
    ];
    expect(recentListeners(events, 1000, 200)).toEqual([events[1], events[2]]);
  });
});

describe("uploadStages", () => {
  const at = (status: string, extra: Partial<{ progress: number; hasMeta: boolean; hashed: boolean }> = {}) => uploadStages({ status, progress: 0, hasMeta: true, hashed: true, ...extra });
  it("follows the queue's statuses", () => {
    expect(at("queued")).toEqual(["wait", "wait", "wait", "wait"]);
    expect(at("analyzing")).toEqual(["done", "work", "wait", "wait"]);
    expect(at("uploading")).toEqual(["done", "done", "work", "wait"]);
    expect(at("done")).toEqual(["done", "done", "done", "done"]);
    expect(at("duplicate")).toEqual(["done", "done", "skip", "skip"]);
  });
  it("places a failure by how far the file got", () => {
    expect(at("error", { hasMeta: false, hashed: false })[0]).toBe("fail");
    expect(at("error", { hashed: false })[1]).toBe("fail");
    expect(at("error", { progress: 0.4 })[2]).toBe("fail");
    expect(at("error", { progress: 1 })[3]).toBe("fail");
  });
});

describe("queueTotals", () => {
  it("weights progress by size and leaves failures out", () => {
    const totals = queueTotals([
      { status: "done", progress: 1, size: 100 },
      { status: "uploading", progress: 0.5, size: 200 },
      { status: "ready", progress: 0, size: 100 },
      { status: "error", progress: 0.9, size: 999 },
      { status: "duplicate", progress: 1, size: 999 },
    ]);
    expect(totals).toMatchObject({ done: 1, uploading: 1, queued: 1, failed: 1, duplicate: 1, bytes: 400, overall: 0.5 });
  });
});

describe("health", () => {
  const report: HealthReport = {
    ok: false,
    backends: { db: "local", auth: "local", storage: "local" },
    settings: { APP_SECRET: "missing" },
    signIn: { ok: false, ms: 1 },
    firestore: { ok: false, ms: 1 },
    storage: {},
  };
  it("does not report unused cloud backends as down", () => {
    expect(backendRows(report).every((row) => row.check === null)).toBe(true);
    expect(settingProblems(report)).toEqual([]);
  });
  it("lists each bucket and the settings of a cloud deployment", () => {
    const cloud: HealthReport = { ...report, backends: { db: "firestore", auth: "firebase", storage: "s3" }, storage: { "r2 (music)": { ok: true, ms: 40 } } };
    expect(backendRows(cloud).map((row) => row.name)).toEqual(["Sign-in", "Database", "r2 (music)"]);
    expect(settingProblems(cloud)).toEqual([{ name: "APP_SECRET", why: "missing" }]);
  });
});

describe("plays by source", () => {
  it("folds every source into four groups", () => {
    expect(groupSources({ mix: { plays: 2 }, autoplay: { plays: 3 }, playlist: { plays: 4 }, search: { plays: 1 }, jam: { plays: 5 }, mystery: { plays: 1 } })).toEqual([5, 4, 1, 6]);
  });
});

describe("weekly retention", () => {
  const day = 86_400_000;
  const now = Date.UTC(2026, 11, 5, 12); // a Saturday
  const monday = Date.UTC(2026, 10, 30);

  it("starts weeks on Monday", () => {
    expect(new Date(weekStart(now)).toISOString()).toBe("2026-11-30T00:00:00.000Z");
    expect(weekStart(monday)).toBe(monday);
    expect(weekStart(monday - 1)).toBe(monday - 7 * day);
  });

  it("follows each joining week forward and skips empty ones", () => {
    const users = [
      { uid: "a", createdAt: monday - 14 * day },
      { uid: "b", createdAt: monday - 13 * day },
      { uid: "c", createdAt: now },
    ];
    const daily: { day: string; users: Record<string, number> }[] = [
      { day: "2026-11-16", users: { a: 1, b: 2 } },
      { day: "2026-11-25", users: { a: 1 } },
      { day: "2026-12-04", users: { b: 1, c: 1, a: 1 } },
    ];
    const cohorts = retentionCohorts(users, daily, now);
    expect(cohorts).toEqual([
      { week: "2026-11-16", size: 2, retention: [1, 0.5, 1] },
      { week: "2026-11-30", size: 1, retention: [1] },
    ]);
    expect(averageRetention(cohorts, 1)).toEqual({ share: 0.5, cohorts: 1 });
    expect(averageRetention(cohorts, 2)).toBeNull();
  });
});

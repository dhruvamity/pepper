/** Pure maths behind the admin screens, kept apart so it can be tested without a browser. */

/**
 * Change between the last `days` of a longer daily series and the `days` before them.
 * `null` when the series doesn't reach back far enough, or the earlier period had nothing.
 */
export function periodChange(longer: readonly { plays: number }[] | undefined, days: number): { previous: number; ratio: number | null } | null {
  if (!longer || longer.length < days * 2) return null;
  const sum = (rows: readonly { plays: number }[]) => rows.reduce((total, row) => total + row.plays, 0);
  const current = sum(longer.slice(-days));
  const previous = sum(longer.slice(-days * 2, -days));
  return { previous, ratio: previous > 0 ? (current - previous) / previous : null };
}

/** People with a play reported inside the window, newest first, one entry each. */
export function recentListeners<T extends { user: string; at: number }>(events: readonly T[], now: number, windowMs: number): T[] {
  const latest = new Map<string, T>();
  for (const event of events) {
    if (now - event.at > windowMs) continue;
    const seen = latest.get(event.user);
    if (!seen || event.at > seen.at) latest.set(event.user, event);
  }
  return [...latest.values()].sort((a, b) => b.at - a.at);
}

export type StageState = "done" | "work" | "wait" | "fail" | "skip";

export const UPLOAD_STAGES = ["Read tags", "Analyse", "Upload", "Save"] as const;

/**
 * Where an upload stands on its four stages, using only what the queue reports. A failed file
 * names no stage, so it is inferred from how far the file got: tags read (`hasMeta`), hash and
 * analysis finished (`hashed`), bytes fully sent (`progress`).
 */
export function uploadStages(item: { status: string; progress: number; hasMeta: boolean; hashed: boolean }): StageState[] {
  const upTo = (index: number, state: StageState): StageState[] => UPLOAD_STAGES.map((_, i) => (i < index ? "done" : i === index ? state : "wait"));
  switch (item.status) {
    case "reading":
      return upTo(0, "work");
    case "analyzing":
      return upTo(1, "work");
    case "ready":
      return upTo(2, "wait");
    case "uploading":
      return upTo(2, "work");
    case "saving":
      return upTo(3, "work");
    case "done":
      return upTo(4, "done");
    case "duplicate":
      return ["done", "done", "skip", "skip"];
    case "error":
      return upTo(!item.hashed ? (item.hasMeta ? 1 : 0) : item.progress >= 1 ? 3 : 2, "fail");
    default:
      return upTo(0, "wait");
  }
}

export interface QueueTotals {
  queued: number;
  uploading: number;
  done: number;
  duplicate: number;
  failed: number;
  bytes: number;
  /** Share of the bytes sent, weighted by size, 0 to 1. Failed files and duplicates are left out. */
  overall: number;
}

export function queueTotals(items: readonly { status: string; progress: number; size: number }[]): QueueTotals {
  const totals: QueueTotals = { queued: 0, uploading: 0, done: 0, duplicate: 0, failed: 0, bytes: 0, overall: 0 };
  let sent = 0;
  for (const item of items) {
    if (item.status === "error") totals.failed++;
    else if (item.status === "duplicate") totals.duplicate++;
    else {
      if (item.status === "done") totals.done++;
      else if (item.status === "uploading" || item.status === "saving") totals.uploading++;
      else totals.queued++;
      totals.bytes += item.size;
      sent += item.size * (item.status === "done" ? 1 : item.status === "uploading" || item.status === "saving" ? Math.min(1, item.progress) : 0);
    }
  }
  totals.overall = totals.bytes ? sent / totals.bytes : 0;
  return totals;
}

export interface HealthCheck {
  ok: boolean;
  ms: number;
  error?: string;
}

export interface HealthReport {
  ok: boolean;
  backends: { db: string; auth: string; storage: string };
  settings: Record<string, string>;
  signIn: HealthCheck;
  firestore: HealthCheck;
  storage: Record<string, HealthCheck>;
}

export interface BackendRow {
  id: string;
  name: string;
  /** `null` when this deployment doesn't use the backend, so there is nothing to ping. */
  check: HealthCheck | null;
  note?: string;
}

/**
 * One row per backend from /api/health. The route always pings Firebase, so on a deployment that
 * keeps data or sign-in locally those results are shown as unused rather than as an outage.
 */
export function backendRows(report: HealthReport): BackendRow[] {
  const rows: BackendRow[] = [
    report.backends.auth === "firebase"
      ? { id: "signIn", name: "Sign-in", check: report.signIn }
      : { id: "signIn", name: "Sign-in", check: null, note: "Local demo accounts" },
    report.backends.db === "firestore"
      ? { id: "database", name: "Database", check: report.firestore }
      : { id: "database", name: "Database", check: null, note: "Local file" },
  ];
  const buckets = Object.entries(report.storage);
  if (!buckets.length) rows.push({ id: "storage", name: "Storage", check: null, note: "Local disk" });
  for (const [name, check] of buckets) rows.push({ id: `storage:${name}`, name, check });
  return rows;
}

/** Settings problems worth showing: only a deployment that uses cloud services needs them. */
export function settingProblems(report: HealthReport): { name: string; why: string }[] {
  if (report.backends.auth !== "firebase" && report.backends.db !== "firestore") return [];
  return Object.entries(report.settings)
    .filter(([, value]) => value !== "ok")
    .map(([name, why]) => ({ name, why }));
}

/** Where plays come from, in the order the stacked chart draws them. */
export const PLAY_GROUPS = [
  { id: "recommended", label: "Mixes, radio and autoplay", sources: ["mix", "radio", "autoplay"] },
  { id: "collections", label: "Albums, playlists and artists", sources: ["album", "playlist", "liked", "artist", "genre"] },
  { id: "browse", label: "Search, Home and song pages", sources: ["search", "home", "track"] },
  { id: "other", label: "Queue, Jam and other", sources: ["queue", "jam", "other"] },
] as const;

/** Plays per group for one day, in PLAY_GROUPS order. A source nobody listed counts as other. */
export function groupSources(sources: Readonly<Record<string, { plays: number }>>): number[] {
  const totals = PLAY_GROUPS.map(() => 0);
  for (const [name, value] of Object.entries(sources)) {
    const at = PLAY_GROUPS.findIndex((group) => (group.sources as readonly string[]).includes(name));
    totals[at === -1 ? totals.length - 1 : at] += value.plays;
  }
  return totals;
}

const WEEK = 7 * 86_400_000;

/** Monday 00:00 UTC of the week holding `at`; 1 January 1970 was a Thursday. */
export const weekStart = (at: number) => Math.floor((at + 3 * 86_400_000) / WEEK) * WEEK - 3 * 86_400_000;

export interface Cohort {
  /** First day of the week they joined (YYYY-MM-DD). */
  week: string;
  size: number;
  /** Share who played something in each week since, the joining week first. */
  retention: number[];
}

/** Whether people who joined in the same week come back week after week. Weeks nobody joined are left out. */
export function retentionCohorts(users: readonly { uid: string; createdAt: number }[], daily: readonly { day: string; users: Readonly<Record<string, number>> }[], now: number, weeks = 8): Cohort[] {
  const current = weekStart(now);
  const active = new Map<number, Set<string>>();
  for (const day of daily) {
    const week = weekStart(Date.parse(`${day.day}T00:00:00Z`));
    const set = active.get(week) ?? new Set<string>();
    for (const uid of Object.keys(day.users)) set.add(uid);
    active.set(week, set);
  }
  return Array.from({ length: weeks }, (_, i) => current - (weeks - 1 - i) * WEEK).flatMap((start) => {
    const members = users.filter((u) => weekStart(u.createdAt) === start);
    if (!members.length) return [];
    const since = Math.round((current - start) / WEEK) + 1;
    return [{
      week: new Date(start).toISOString().slice(0, 10),
      size: members.length,
      retention: Array.from({ length: since }, (_, w) => members.filter((u) => active.get(start + w * WEEK)?.has(u.uid)).length / members.length),
    }];
  });
}

/** Average share still listening `week` weeks after joining, over the cohorts old enough to say. The week in progress is left out. */
export function averageRetention(cohorts: readonly Cohort[], week: number): { share: number; cohorts: number } | null {
  const rows = cohorts.filter((c) => c.retention.length > week + 1);
  if (!rows.length) return null;
  const people = rows.reduce((sum, c) => sum + c.size, 0);
  return { share: rows.reduce((sum, c) => sum + c.retention[week] * c.size, 0) / people, cohorts: rows.length };
}

import { retentionCohorts, weekStart } from "@/lib/admin-metrics";
import { requireAdmin } from "@/lib/server/auth";
import { repo } from "@/lib/server/db";
import { json, route } from "@/lib/server/http";

const WEEKS = 8;
const USERS = 1000;
const DAY = 86_400_000;

/** Weekly joining cohorts and who still listens: the last eight weeks of daily totals, read once. */
export const GET = route(async (req) => {
  await requireAdmin(req);
  const db = await repo();
  const now = Date.now();
  const from = weekStart(now) - (WEEKS - 1) * 7 * DAY;
  const keys = Array.from({ length: Math.floor((now - from) / DAY) + 1 }, (_, i) => new Date(from + i * DAY).toISOString().slice(0, 10));
  const [daily, users, total] = await Promise.all([db.getDaily(keys), db.listUsers(USERS), db.countUsers()]);
  return json({ weeks: WEEKS, cohorts: retentionCohorts(users, daily, now, WEEKS), partial: total > users.length });
});

import { describe, expect, it } from "vitest";
import { homePromoIds, uploadsThisWeek } from "@/lib/home-promos";

const now = Date.UTC(2026, 11, 5, 12);
const day = 86_400_000;

describe("home announcements", () => {
  it("counts songs added since Monday, newest first", () => {
    const tracks = [{ id: "old", createdAt: now - 7 * day }, { id: "tue", createdAt: now - 4 * day }, { id: "today", createdAt: now - 1000 }];
    expect(uploadsThisWeek(tracks, now)).toEqual(["today", "tue"]);
  });

  it("announces this week's uploads again next week even after a dismissal", () => {
    const first = homePromoIds({ salt: false, newSongs: 3, now, dismissed: [] });
    expect(first).toEqual(["uploads-2026-11-30", "salt-intro"]);
    expect(homePromoIds({ salt: false, newSongs: 3, now, dismissed: first })).toEqual([]);
    expect(homePromoIds({ salt: false, newSongs: 1, now: now + 7 * day, dismissed: first })).toEqual(["uploads-2026-12-07"]);
  });

  it("introduces Salt's own catalogue inside Salt", () => {
    expect(homePromoIds({ salt: true, newSongs: 3, now, dismissed: [] })).toEqual(["salt-cosmos"]);
  });
});

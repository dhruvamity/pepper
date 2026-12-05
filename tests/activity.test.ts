import { describe, expect, it } from "vitest";
import { sharesActivityWith } from "@/lib/activity";

describe("who sees listening activity", () => {
  it("shares with every contact by default", () => {
    expect(sharesActivityWith({}, "friend")).toBe(true);
  });

  it("respects a switched-off or selected audience", () => {
    expect(sharesActivityWith({ activitySharing: false }, "friend")).toBe(false);
    expect(sharesActivityWith({ activityAudience: "selected", activityVisibleTo: ["other"] }, "friend")).toBe(false);
    expect(sharesActivityWith({ activityAudience: "selected", activityVisibleTo: ["friend"] }, "friend")).toBe(true);
  });

  it("keeps an older saved choice of contacts", () => {
    expect(sharesActivityWith({ activitySharing: true, activityVisibleTo: [] }, "friend")).toBe(false);
  });
});

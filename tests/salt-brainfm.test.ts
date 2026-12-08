import { describe, expect, it } from "vitest";
import {
  getAllBrainFmTracks,
  getBrainFmCatalogSnapshot,
  getBrainFmHomeSections,
  getBrainFmTrack,
  getDailyFocusMix,
  getDailyFocusMixes,
  isBrainFmTrack,
} from "@/lib/salt/brainfm";

describe("Salt Brain.fm Focus System", () => {
  it("loads all 577 cataloged focus soundscapes", () => {
    const tracks = getAllBrainFmTracks();
    expect(tracks.length).toBe(577);
  });

  it("correctly identifies brain.fm track IDs", () => {
    const first = getAllBrainFmTracks()[0];
    expect(isBrainFmTrack(first.id)).toBe(true);
    expect(isBrainFmTrack("non-existent-id")).toBe(false);

    const track = getBrainFmTrack(first.id);
    expect(track).toBeDefined();
    expect(track?.title).toBe(first.title);
    expect(track?.category).toBeDefined();
  });

  it("builds a complete catalog snapshot for the client-side search and playback index", () => {
    const snapshot = getBrainFmCatalogSnapshot();
    expect(snapshot.tracks.length).toBe(577);
    expect(snapshot.artists["brain-fm"]).toBeDefined();
    expect(snapshot.tracks[0].hasLyrics).toBe(false);
  });

  it("generates 6 daily-shuffled mixes", () => {
    const mixes = getDailyFocusMixes("2026-11-21");
    expect(mixes.length).toBe(6);

    const ids = mixes.map((m) => m.id);
    expect(ids).toContain("salt-daily");
    expect(ids).toContain("salt-deep-work");
    expect(ids).toContain("salt-creative");
    expect(ids).toContain("salt-learning");
    expect(ids).toContain("salt-rain");
    expect(ids).toContain("salt-momentum");

    for (const mix of mixes) {
      expect(mix.trackIds.length).toBeGreaterThanOrEqual(40);
      expect(mix.coverTrackIds.length).toBe(4);
    }
  });

  it("produces deterministic shuffles for the same day and different shuffles across days", () => {
    const day1Mix = getDailyFocusMix("salt-daily", "2026-11-21");
    const day1MixAgain = getDailyFocusMix("salt-daily", "2026-11-21");
    const day2Mix = getDailyFocusMix("salt-daily", "2026-11-22");

    expect(day1Mix?.trackIds).toEqual(day1MixAgain?.trackIds);
    expect(day1Mix?.trackIds).not.toEqual(day2Mix?.trackIds);
  });

  it("builds full home sections with daily mixes and category shelves", () => {
    const sections = getBrainFmHomeSections("2026-11-21");
    expect(sections.length).toBe(5);
    expect(sections[0].kind).toBe("mixes");
    expect(sections[1].kind).toBe("tracks");
    expect(sections[2].kind).toBe("tracks");
    expect(sections[3].kind).toBe("tracks");
    expect(sections[4].kind).toBe("tracks");
  });
});

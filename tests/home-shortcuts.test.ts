import { describe, expect, it } from "vitest";
import { homeShortcuts, type ShortcutInput } from "@/lib/home-shortcuts";

const empty: ShortcutInput = { hasLikes: false, recentAlbumIds: [], mixIds: [], ownPlaylistIds: [], savedPlaylistIds: [], newestAlbumIds: [] };

describe("homeShortcuts", () => {
  it("leads with Liked Songs, then recent albums, mixes and playlists, at most eight", () => {
    const tiles = homeShortcuts({ ...empty, hasLikes: true, recentAlbumIds: ["a", "a", "b", "c", "d", "e"], mixIds: ["m1", "m2", "m3"], ownPlaylistIds: ["p1", "p2"], savedPlaylistIds: ["s1"] });
    expect(tiles.map((t) => `${t.type}:${t.id}`)).toEqual(["liked:liked", "album:a", "album:b", "album:c", "album:d", "mix:m1", "mix:m2", "playlist:p1"]);
  });

  it("does not repeat a playlist that is both owned and saved", () => {
    const tiles = homeShortcuts({ ...empty, ownPlaylistIds: ["p"], savedPlaylistIds: ["p"] });
    expect(tiles).toEqual([{ type: "playlist", id: "p" }]);
  });

  it("fills a thin row with new albums without repeating recent ones", () => {
    const tiles = homeShortcuts({ ...empty, recentAlbumIds: ["a"], newestAlbumIds: ["a", "n1", "n2", "n3", "n4"] });
    expect(tiles.map((t) => t.id)).toEqual(["a", "n1", "n2", "n3"]);
  });

  it("is empty for an empty library", () => {
    expect(homeShortcuts(empty)).toEqual([]);
  });
});

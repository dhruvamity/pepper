import { describe, expect, it } from "vitest";
import { homeExcludedPlaylist } from "@/lib/home-exclusions";
import { presentPlaylist, shortPlaylistName } from "@/lib/playlist-names";
import type { Playlist } from "@/lib/types";

const list = (name: string, shared = true): Playlist => ({ id: name, ownerUid: "o", ownerName: "Pepper", name, trackIds: ["a"], createdAt: 0, updatedAt: 0, shared });

describe("curated playlist names", () => {
  it("shortens imported names and leaves everything else alone", () => {
    expect(presentPlaylist(list("Bhatt Camp & Late-Night Noir: Seductive Bollywood")).name).toBe("Bollywood Noir");
    expect(presentPlaylist(list("King  Khan: The Pure Shah Rukh Khan Anthology ")).name).toBe("King Khan");
    expect(presentPlaylist(list("Renamed by an admin")).name).toBe("Renamed by an admin");
    // A listener's own playlist is never renamed, even with the same title.
    expect(presentPlaylist(list("Indie Pop Mix", false)).name).toBe("Indie Pop Mix");
  });

  it("still finds the sleep playlist under either name", () => {
    const stored = list("Sleep music for deep sleeping");
    expect(homeExcludedPlaylist([list("x"), stored])).toBe(stored);
    const shown = presentPlaylist(stored);
    expect(shown.name).toBe("Deep Sleep");
    expect(homeExcludedPlaylist([shown])).toBe(shown);
    expect(shortPlaylistName(shown.name)).toBe("Deep Sleep");
  });
});

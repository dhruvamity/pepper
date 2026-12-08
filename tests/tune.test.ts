import { describe, expect, it } from "vitest";
import { NEUTRAL, readTune, tuneFactor, tuneParams } from "@/lib/recs/tune";
import type { AudioFeatures } from "@/lib/types";

const song = (energy: number, bpm: number | null) => ({ features: { energy, bpm } as AudioFeatures });

describe("tune this mix", () => {
  it("leaves scores alone with the sliders in the middle", () => {
    expect(tuneFactor(song(0.1, 70), false, NEUTRAL)).toBe(1);
    expect(tuneFactor(song(0.1, 70), false)).toBe(1);
  });

  it("prefers songs near the energy and tempo asked for", () => {
    const lively = { ...NEUTRAL, energy: 100 };
    expect(tuneFactor(song(0.9, null), false, lively)).toBeGreaterThan(tuneFactor(song(0.2, null), false, lively));
    const slow = { ...NEUTRAL, tempo: 10 };
    expect(tuneFactor(song(0.5, 82), false, slow)).toBeGreaterThan(tuneFactor(song(0.5, 160), false, slow));
  });

  it("moves between new songs and favourites", () => {
    expect(tuneFactor(song(0.5, 100), true, { ...NEUTRAL, familiarity: 90 })).toBe(1);
    expect(tuneFactor(song(0.5, 100), false, { ...NEUTRAL, familiarity: 90 })).toBeLessThan(0.5);
    expect(tuneFactor(song(0.5, 100), true, { ...NEUTRAL, familiarity: 10 })).toBeLessThan(0.5);
  });

  it("round-trips only the sliders that were moved", () => {
    const params = tuneParams({ energy: 80, tempo: 50, familiarity: 50 });
    expect(params).toEqual({ energy: "80" });
    expect(readTune((key) => params[key])).toEqual({ energy: 80, tempo: 50, familiarity: 50 });
    expect(readTune((key) => ({ energy: "nope", tempo: "999" })[key as "energy"])).toEqual({ energy: 50, tempo: 100, familiarity: 50 });
    expect(readTune(() => null)).toBeUndefined();
  });
});

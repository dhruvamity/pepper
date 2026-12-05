import { describe, expect, it } from "vitest";
import { glowHue } from "@/lib/util";

const parts = (css: string) => css.match(/[\d.]+/g)!.map(Number);

describe("glowHue", () => {
  it("lifts very dark covers and calms neon ones", () => {
    const [, darkSat, darkLight] = parts(glowHue("#1a0505"));
    expect(darkLight).toBe(40);
    expect(darkSat).toBeLessThanOrEqual(82);
    const [, neonSat, neonLight] = parts(glowHue("#aaff00"));
    expect(neonSat).toBe(82);
    expect(neonLight).toBeLessThanOrEqual(62);
  });
  it("keeps greys grey and falls back to the accent", () => {
    expect(parts(glowHue("#777777"))[1]).toBe(0);
    expect(glowHue(undefined)).toBe("var(--color-accent)");
    expect(glowHue("red")).toBe("var(--color-accent)");
  });
});

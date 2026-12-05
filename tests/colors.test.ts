import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Colours belong in tokens (globals.css), so Pepper and Salt differ only in token values.
 * This fails when a hex colour appears in a view file outside the allowed palette files.
 */
const root = fileURLToPath(new URL("..", import.meta.url));

/** Files that own a palette of their own. */
const PALETTES = new Set([
  "src/components/admin/charts.tsx", // validated chart series colours
]);

/**
 * Hex colours still waiting to move into tokens, per file. This may only shrink: lower a number
 * (or delete the line) as a screen is restyled.
 */
const BACKLOG: Record<string, number> = {
  "src/app/admin/page.tsx": 1,
  "src/app/admin/upload/page.tsx": 3,
  "src/app/album/[id]/page.tsx": 1,
  "src/app/artist/[id]/page.tsx": 2,
  "src/app/friends/page.tsx": 2,
  "src/app/genre/[id]/page.tsx": 4,
  "src/app/layout.tsx": 1,
  "src/app/library/page.tsx": 2,
  "src/app/liked/page.tsx": 2,
  "src/app/login/page.tsx": 10,
  "src/app/manifest.ts": 2,
  "src/app/page.tsx": 6,
  "src/app/playlist/[id]/page.tsx": 1,
  "src/app/search/page.tsx": 7,
  "src/app/stats/page.tsx": 1,
  "src/app/track/[id]/page.tsx": 1,
  "src/components/admin/track-form.tsx": 1,
  "src/components/icons.tsx": 4,
  "src/components/nav/mode-switcher.tsx": 23,
  "src/components/nav/profile-sheet.tsx": 1,
  "src/components/nav/sidebar.tsx": 14,
  "src/components/nav/top-bar.tsx": 3,
  "src/components/player/jam-panel.tsx": 3,
  "src/components/player/lyrics.tsx": 1,
  "src/components/player/mini-player.tsx": 1,
  "src/components/player/now-playing.tsx": 2,
  "src/components/ui/cover.tsx": 2,
  "src/components/ui/global-sheets.tsx": 1,
  "src/components/ui/media.tsx": 3,
};

const HEX = /(?<![&\w])#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})\b/g;

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "api" ? [] : sources(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

describe("hardcoded colours", () => {
  const counts = new Map(
    ["src/app", "src/components"]
      .flatMap((dir) => sources(join(root, dir)))
      .map((path) => [relative(root, path), readFileSync(path, "utf8").match(HEX)?.length ?? 0] as const)
      .filter(([file, n]) => n > 0 && !PALETTES.has(file)),
  );

  it("adds none to app/ or components/", () => {
    const over = [...counts].filter(([file, n]) => n > (BACKLOG[file] ?? 0)).map(([file, n]) => `${file}: ${n} (allowed ${BACKLOG[file] ?? 0})`);
    expect(over).toEqual([]);
  });

  it("keeps the backlog honest", () => {
    const stale = Object.entries(BACKLOG).filter(([file, n]) => (counts.get(file) ?? 0) < n).map(([file, n]) => `${file}: lower ${n} to ${counts.get(file) ?? 0}`);
    expect(stale).toEqual([]);
  });
});

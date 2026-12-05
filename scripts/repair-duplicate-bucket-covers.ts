/** Repoint inaccessible b2_2 image refs to verified identical keys already available in b2. */
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Track } from "../src/lib/types";
import { parseMediaRef, toMediaRef } from "../src/lib/util";

function parseApply(argv: string[]): boolean {
  const unknown = argv.filter((arg) => !["--apply", "--dry-run", "--help"].includes(arg));
  if (unknown.length) throw new Error(`Unknown option: ${unknown.join(", ")}`);
  if (argv.includes("--apply") && argv.includes("--dry-run")) throw new Error("Choose either --apply or --dry-run.");
  if (argv.includes("--help")) {
    console.log("Usage: npx tsx scripts/repair-duplicate-bucket-covers.ts [--dry-run | --apply]");
    process.exit(0);
  }
  return argv.includes("--apply");
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const result = new Array<R>(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      result[index] = await fn(items[index]);
    }
  }));
  return result;
}

async function main() {
  const apply = parseApply(process.argv.slice(2));
  try {
    process.loadEnvFile?.(".env.local");
  } catch {
    // No local env file.
  }
  const [{ repo }, { provider }, { config }] = await Promise.all([
    import("../src/lib/server/db"),
    import("../src/lib/server/storage"),
    import("../src/lib/server/env"),
  ]);
  const db = await repo();
  const catalog = await db.getCatalog();
  const healthy = provider("b2");
  if (!healthy) throw new Error("The b2 storage provider is not configured.");

  const b2Keys = new Set<string>();
  for (const track of catalog.tracks) {
    if (!track.cover) continue;
    for (const refValue of [track.cover.sm, track.cover.lg]) {
      const ref = parseMediaRef(refValue);
      if (ref?.provider === "b2") b2Keys.add(ref.key);
    }
  }
  const candidates = catalog.tracks.flatMap((track) => {
    if (!track.cover?.sm.startsWith("b2_2:") || !track.cover.lg.startsWith("b2_2:")) return [];
    const sm = parseMediaRef(track.cover.sm)!;
    const lg = parseMediaRef(track.cover.lg)!;
    return b2Keys.has(sm.key) && b2Keys.has(lg.key) ? [{ track, smKey: sm.key, lgKey: lg.key }] : [];
  });
  const keys = [...new Set(candidates.flatMap(({ smKey, lgKey }) => [smKey, lgKey]))];
  const accessible = new Set<string>();
  await mapLimit(keys, 12, async (key) => {
    try {
      const object = await healthy.head(key);
      if (object?.size && object.contentType?.startsWith("image/")) accessible.add(key);
    } catch {
      // Only use object copies that can actually be fetched from the healthy provider.
    }
  });
  const verified = candidates.filter(({ smKey, lgKey }) => accessible.has(smKey) && accessible.has(lgKey));
  const originals = await mapLimit(verified, 8, async ({ track }) => {
    const full = await db.getTrack(track.id);
    if (!full || !full.cover || full.cover.sm !== track.cover?.sm || full.cover.lg !== track.cover?.lg) {
      throw new Error(`Track ${track.id} changed during the scan; rerun the dry run.`);
    }
    return full;
  });
  const nextTracks: Track[] = originals.map((track) => {
    const ref = parseMediaRef(track.cover!.sm)!;
    return {
      ...track,
      cover: {
        ...track.cover!,
        sm: toMediaRef("b2", ref.key),
        lg: toMediaRef("b2", parseMediaRef(track.cover!.lg)!.key),
      },
      updatedAt: Date.now(),
    };
  });
  console.log(`Catalog tracks: ${catalog.tracks.length}`);
  console.log(`Tracks pointing at b2_2 with identical keys also referenced in b2: ${candidates.length}`);
  console.log(`Tracks with both image objects verified readable in b2: ${verified.length}`);
  console.log(`Repoint cover refs: ${verified.length} · uploaded/deleted objects: 0`);
  console.log(`Mode: ${apply ? "APPLY" : "DRY RUN — no writes"}`);
  if (!apply || !nextTracks.length) return;

  const backupDir = path.join(config.dataDir, "exports");
  await mkdir(backupDir, { recursive: true });
  const backupPath = path.join(backupDir, `cover-refs-before-b2-fallback-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  const temp = `${backupPath}.tmp`;
  await writeFile(temp, `${JSON.stringify({ createdAt: new Date().toISOString(), tracks: originals }, null, 2)}\n`, { flag: "wx" });
  await rename(temp, backupPath);

  try {
    await db.importBatch({ tracks: nextTracks });
    const after = await db.getCatalog();
    const byId = new Map(after.tracks.map((track) => [track.id, track]));
    for (const track of nextTracks) {
      const actual = byId.get(track.id);
      if (!actual || actual.cover?.sm !== track.cover?.sm || actual.cover?.lg !== track.cover?.lg) {
        throw new Error(`Updated cover reference did not verify for ${track.title}.`);
      }
    }
    console.log(`Verified ${nextTracks.length} cover refs now use b2. Backup: ${backupPath}`);
  } catch (error) {
    try {
      await db.importBatch({ tracks: originals });
      throw new Error(`Cover-ref verification failed; originals restored. Backup: ${backupPath}. ${(error as Error).message}`);
    } catch (rollbackError) {
      if ((rollbackError as Error).message.includes("originals restored")) throw rollbackError;
      throw new Error(`Cover-ref update failed and automatic rollback also failed. Backup: ${backupPath}. ${(rollbackError as Error).message}`);
    }
  }
}

main().catch((error) => {
  console.error(`Cover-ref repair failed: ${(error as Error).message}`);
  process.exitCode = 1;
});

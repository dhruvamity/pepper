/** Repair the two catalog tracks currently missing cover refs; dry-run unless --apply is given. */
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { ImageSet, Track } from "../src/lib/types";
import { toMediaRef } from "../src/lib/util";

const sabTeraArtwork = new URL("../music-final/artwork/t52570d012356096-source.jpg", import.meta.url);
const sabTeraArtworkSha256 = "5b540f599b2d87861d9a0efbf0a3d97278481939e65cbcc45fe3bd0f25ab4977";
const sabTeraFile = fileURLToPath(new URL("../music/_library/Armaan Malik, Shraddha Kapoor - Sab Tera.mp3", import.meta.url));
const targets = {
  sanamRe: "td7f57fe86bd4c91",
  sabTera: "t52570d012356096",
};

function parseApply(argv: string[]): boolean {
  const unknown = argv.filter((arg) => !["--apply", "--dry-run", "--help"].includes(arg));
  if (unknown.length) throw new Error(`Unknown option: ${unknown.join(", ")}`);
  if (argv.includes("--apply") && argv.includes("--dry-run")) throw new Error("Choose either --apply or --dry-run.");
  if (argv.includes("--help")) {
    console.log("Usage: npx tsx scripts/backfill-missing-covers.ts [--dry-run | --apply]");
    process.exit(0);
  }
  return argv.includes("--apply");
}

async function main() {
  const apply = parseApply(process.argv.slice(2));
  try {
    process.loadEnvFile?.(".env.local");
  } catch {
    // No local env file.
  }
  const [{ repo }, { provider }, { readTags, coverImages }] = await Promise.all([
    import("../src/lib/server/db"),
    import("../src/lib/server/storage"),
    import("../src/lib/import/media"),
  ]);
  const db = await repo();
  const catalog = await db.getCatalog();
  const originals = await Promise.all([db.getTrack(targets.sanamRe), db.getTrack(targets.sabTera)]);
  const [sanam, sabTera] = originals;
  if (!sanam || !sabTera) throw new Error("A target song is missing from the catalog.");
  if (sanam.cover || sabTera.cover) throw new Error("A target song already has a cover; refusing to overwrite it.");
  if (sanam.title !== "Sanam Re" || sabTera.title !== "Sab Tera") throw new Error("Track IDs no longer match the expected songs.");

  // Reuse the healthy copy of the album art already referenced by another track on Sanam Re's album.
  const albumSiblings = catalog.tracks.filter((track) => track.id !== sanam.id && track.album.id === sanam.album.id && track.cover);
  let albumSibling: (typeof catalog.tracks)[number] | undefined;
  let sanamCover: ImageSet | undefined;
  for (const sibling of albumSiblings) {
    const siblingRefs = sibling.cover!;
    const refs = [siblingRefs.sm, siblingRefs.lg].map((ref) => {
      const split = ref.indexOf(":");
      return { pid: ref.slice(0, split), key: ref.slice(split + 1) };
    });
    const checks = await Promise.all(refs.map(({ pid, key }) => provider(pid)?.head(key).then(Boolean).catch(() => false)));
    if (checks.every(Boolean)) {
      albumSibling = sibling;
      sanamCover = siblingRefs;
      break;
    }
  }
  if (!sanamCover) throw new Error("No reachable same-album cover is available for Sanam Re.");

  const artwork = await readFile(sabTeraArtwork).catch(async (error: NodeJS.ErrnoException) => {
    if (error.code !== "ENOENT") throw error;
    const { draft, picture } = await readTags(sabTeraFile);
    if (draft.title !== "Sab Tera" || !draft.artists.includes("Armaan Malik") || !draft.artists.includes("Shraddha Kapoor") || !picture?.data.length) {
      throw new Error("The local Sab Tera source does not match the track or has no embedded artwork.");
    }
    return picture.data;
  });
  if (createHash("sha256").update(artwork).digest("hex") !== sabTeraArtworkSha256) {
    throw new Error("The source artwork for Sab Tera failed its checksum.");
  }
  const processed = await coverImages(artwork);
  if (!processed) throw new Error("Embedded artwork for Sab Tera could not be processed.");
  const healthyBucket = provider("b2");
  if (!healthyBucket) throw new Error("The healthy b2 storage provider is not configured.");
  const sabKeys = {
    sm: `img/covers/${processed.hash}-sm.${processed.ext}`,
    lg: `img/covers/${processed.hash}-lg.${processed.ext}`,
  };
  const sabTeraCover: ImageSet = {
    sm: toMediaRef("b2", sabKeys.sm),
    lg: toMediaRef("b2", sabKeys.lg),
    color: processed.color,
  };
  const objectBytes = [processed.sm.length, processed.lg.length];
  const objectBodies = [processed.sm, processed.lg];
  const objectKeys = [sabKeys.sm, sabKeys.lg];
  const existing = await Promise.all(objectKeys.map((key) => healthyBucket.head(key)));
  const updates = [
    { original: sanam, cover: sanamCover },
    { original: sabTera, cover: sabTeraCover },
  ] as const;
  console.log(`Database: ${db.kind} · catalog tracks: ${catalog.tracks.length}`);
  console.log(`Sanam Re: reuse reachable album art from ${albumSibling?.title} (${sanamCover.sm.split(":")[0]})`);
  console.log(`Sab Tera: process embedded artwork and store on b2 (${objectBytes.map((n) => `${Math.round(n / 1024)} KB`).join(" + ")})`);
  console.log(`Mode: ${apply ? "APPLY" : "DRY RUN — no writes"}`);
  if (!apply) return;

  const backupDir = path.join((await import("../src/lib/server/env")).config.dataDir, "exports");
  await mkdir(backupDir, { recursive: true });
  const backupPath = path.join(backupDir, `track-covers-before-backfill-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  const tempBackup = `${backupPath}.tmp`;
  await writeFile(tempBackup, `${JSON.stringify({ createdAt: new Date().toISOString(), tracks: originals }, null, 2)}\n`, { flag: "wx" });
  await rename(tempBackup, backupPath);
  const created: { key: string; size: number; counted: boolean }[] = [];
  const saved: Track[] = [];
  try {
    for (let i = 0; i < objectKeys.length; i++) {
      if (existing[i]) continue;
      await healthyBucket.put(objectKeys[i], objectBodies[i], "image/webp", "public, max-age=31536000, immutable");
      const createdObject = { key: objectKeys[i], size: objectBytes[i], counted: false };
      created.push(createdObject);
      await db.addStorageUsage("b2", objectBytes[i], 1);
      createdObject.counted = true;
    }
    for (const update of updates) {
      const next = { ...update.original, cover: update.cover, updatedAt: Date.now() };
      await db.saveTrack(next);
      saved.push(update.original);
    }
    for (const update of updates) {
      const actual = await db.getTrack(update.original.id);
      if (!actual || JSON.stringify(actual.cover) !== JSON.stringify(update.cover)) throw new Error(`Saved cover did not verify for ${update.original.title}.`);
    }
    for (const key of objectKeys) if (!(await healthyBucket.head(key))) throw new Error(`Uploaded cover object is unavailable: ${key}`);
    console.log(`Verified: Sanam Re and Sab Tera now have cover refs. Backup: ${backupPath}`);
  } catch (error) {
    for (const original of saved.reverse()) {
      try {
        await db.saveTrack(original);
      } catch (rollbackError) {
        console.error(`Could not restore ${original.title}: ${(rollbackError as Error).message}`);
      }
    }
    for (const object of created) {
      try {
        await healthyBucket.delete(object.key);
        if (object.counted) await db.addStorageUsage("b2", -object.size, -1);
      } catch (rollbackError) {
        console.error(`Could not remove ${object.key}: ${(rollbackError as Error).message}`);
      }
    }
    throw new Error(`Cover backfill failed: ${(error as Error).message}. Backup: ${backupPath}`);
  }
}

main().catch((error) => {
  console.error(`Cover backfill failed: ${(error as Error).message}`);
  process.exitCode = 1;
});

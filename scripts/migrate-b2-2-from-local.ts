/** Restore media that referenced the lost b2_2 bucket from original local audio files.
 *
 * Dry-run by default. Pass --apply and one or more --source-dir paths to write assets to the
 * replacement B2_2 bucket and update the track documents. Provider IDs intentionally remain
 * b2_2 so playback URLs stay compatible with the existing catalog and deployments.
 */
import { mkdir, readFile, readdir, rename, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Track } from "../src/lib/types";

const AUDIO_EXTENSIONS = new Set([".mp3", ".m4a", ".mp4", ".aac", ".ogg", ".oga", ".opus", ".flac", ".wav"]);

function options(argv: string[]) {
  const sourceDirs: string[] = [];
  let apply = false;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--apply") apply = true;
    else if (arg === "--dry-run") apply = false;
    else if (arg === "--source-dir") {
      const value = argv[++i];
      if (!value) throw new Error("--source-dir needs a path");
      sourceDirs.push(path.resolve(value));
    } else if (arg === "--help") {
      console.log("Usage: npx tsx scripts/migrate-b2-2-from-local.ts [--dry-run | --apply] --source-dir <path> [--source-dir <path> ...]");
      process.exit(0);
    } else throw new Error(`Unknown option: ${arg}`);
  }
  return { apply, sourceDirs: [...new Set(sourceDirs)] };
}

async function walkAudio(root: string): Promise<string[]> {
  const files: string[] = [];
  async function walk(dir: string) {
    let entries;
    try {
      entries = await readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (["node_modules", ".git", ".next", ".vercel", ".turbo"].includes(entry.name)) continue;
        await walk(file);
      } else if (entry.isFile() && AUDIO_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
        files.push(file);
      }
    }
  }
  await walk(root);
  return files;
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const result = new Array<R>(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const index = next++;
      result[index] = await fn(items[index], index);
    }
  }));
  return result;
}

/** Run a bounded batch and stop scheduling work as soon as any item fails. */
async function mapLimitFailFast<T, R>(items: T[], limit: number, fn: (item: T, index: number) => Promise<R>): Promise<R[]> {
  const result = new Array<R>(items.length);
  let next = 0;
  let firstError: unknown;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (!firstError) {
      const index = next++;
      if (index >= items.length) return;
      try {
        result[index] = await fn(items[index], index);
      } catch (error) {
        firstError ??= error;
        return;
      }
    }
  }));
  if (firstError) throw firstError;
  return result;
}

function describeUploadError(error: unknown): string {
  const value = error as {
    name?: string;
    message?: string;
    Code?: string;
    code?: string;
    $metadata?: { httpStatusCode?: number; requestId?: string };
  };
  const status = value.$metadata?.httpStatusCode;
  const code = value.Code ?? value.code ?? value.name;
  const details = [status ? `HTTP ${status}` : undefined, code, value.message ?? String(error)].filter(Boolean);
  return details.join(" / ");
}

async function main() {
  try {
    process.loadEnvFile?.(".env.local");
  } catch {
    // Use the process environment when there is no local env file.
  }
  const { apply, sourceDirs } = options(process.argv.slice(2));
  if (!sourceDirs.length) throw new Error("Provide the original audio folders with --source-dir.");

  const [
    { firebaseAdminApp },
    { getFirestore },
    { repo },
    { config },
    { provider },
    { toMediaRef },
    { aacEncoder, coverImages, encodeAndAnalyze, readTags, sha256File },
    { CACHE_IMMUTABLE },
    { S3Client, ListObjectsV2Command },
  ] = await Promise.all([
    import("../src/lib/server/firebase-admin"),
    import("firebase-admin/firestore"),
    import("../src/lib/server/db"),
    import("../src/lib/server/env"),
    import("../src/lib/server/storage"),
    import("../src/lib/util"),
    import("../src/lib/import/media"),
    import("../src/lib/server/storage"),
    import("@aws-sdk/client-s3"),
  ]);

  if (config.db !== "firestore" || config.storage.kind !== "s3") throw new Error("Live Firestore and cloud storage are required.");
  const target = provider("b2_2");
  const targetConfig = config.storage.s3.find((item) => item.id === "b2_2");
  if (!target || !targetConfig || target.kind !== "s3") throw new Error("The replacement B2_2 bucket is not configured.");
  const db = await repo();
  const firestore = getFirestore(firebaseAdminApp());
  const snapshot = await firestore.collection("tracks").get();
  const tracks = snapshot.docs.map((doc) => doc.data() as Track);
  const targetAudioTracks = tracks.filter((track) => track.audio.provider === "b2_2");

  const wantedByHash = new Map<string, Track[]>();
  for (const track of tracks) {
    const sourceHash = track.audio.sourceSha256 || track.audio.sha256;
    const matches = wantedByHash.get(sourceHash) ?? [];
    matches.push(track);
    wantedByHash.set(sourceHash, matches);
  }
  const files = [...new Set((await Promise.all(sourceDirs.map(walkAudio))).flat())];
  const candidates = new Map<string, { file: string; digest: string }[]>();
  await mapLimit(files, 10, async (file) => {
    const digest = await sha256File(file);
    if (wantedByHash.has(digest)) {
      const matches = candidates.get(digest) ?? [];
      matches.push({ file, digest });
      candidates.set(digest, matches);
    }
    return undefined;
  });

  const sourceFor = new Map<string, string>();
  for (const [hash, matches] of candidates) {
    for (const track of wantedByHash.get(hash) ?? []) {
      const preferred = matches.find((candidate) => path.basename(candidate.file) === track.audio.originalName) ?? matches[0];
      sourceFor.set(track.id, preferred.file);
    }
  }
  const missingAudio = targetAudioTracks.filter((track) => !sourceFor.has(track.id));
  if (missingAudio.length) {
    console.log(`Source files found: ${sourceFor.size}/${tracks.length} tracks`);
    throw new Error(`${missingAudio.length} B2_2 audio source files are missing; no uploads or catalog changes were made.`);
  }

  type CoverPayload = Awaited<ReturnType<typeof coverImages>>;
  const prepared = await mapLimit(tracks, 8, async (track) => {
    const sourceFile = sourceFor.get(track.id);
    if (!sourceFile) return { track, sourceFile: undefined, cover: null as CoverPayload, albumFallback: false };
    const tags = await readTags(sourceFile);
    const cover = tags.picture ? await coverImages(tags.picture.data) : null;
    return { track, sourceFile, cover, albumFallback: false };
  });

  const albumCovers = new Map<string, NonNullable<CoverPayload>>();
  for (const item of prepared) {
    if (item.cover && item.track.album?.id && !albumCovers.has(item.track.album.id)) albumCovers.set(item.track.album.id, item.cover);
  }
  for (const item of prepared) {
    if (!item.cover && item.track.album?.id) {
      const fallback = albumCovers.get(item.track.album.id);
      if (fallback) {
        item.cover = fallback;
        item.albumFallback = true;
      }
    }
  }

  const imageObjects = new Map<string, { body: Buffer; contentType: string }>();
  const updated = new Map<string, Track>();
  let coversRepointed = 0;
  let tracksWithArt = 0;
  let albumFallbacks = 0;
  let noArt = 0;
  for (const item of prepared) {
    const { track, cover } = item;
    if (!cover) {
      noArt++;
      continue;
    }
    tracksWithArt++;
    if (item.albumFallback) albumFallbacks++;
    const smKey = `img/covers/${cover.hash}-sm.webp`;
    const lgKey = `img/covers/${cover.hash}-lg.webp`;
    imageObjects.set(smKey, { body: cover.sm, contentType: "image/webp" });
    imageObjects.set(lgKey, { body: cover.lg, contentType: "image/webp" });
    if (!track.cover || track.cover.sm !== toMediaRef("b2_2", smKey) || track.cover.lg !== toMediaRef("b2_2", lgKey)) {
      updated.set(track.id, {
        ...(updated.get(track.id) ?? track),
        cover: { sm: toMediaRef("b2_2", smKey), lg: toMediaRef("b2_2", lgKey), color: cover.color },
      });
      coversRepointed++;
    }
  }

  const audioBytesExpected = targetAudioTracks.reduce((sum, track) => sum + track.audio.size, 0);
  console.log(`Catalog tracks: ${tracks.length}`);
  console.log(`Original audio matches: ${sourceFor.size}/${tracks.length}`);
  console.log(`B2_2 audio objects to rebuild: ${targetAudioTracks.length} (${(audioBytesExpected / 1024 ** 3).toFixed(2)} GiB stored before)`);
  console.log(`Tracks with embedded or same-album cover art: ${tracksWithArt}`);
  console.log(`Unique cover objects to upload to replacement bucket: ${imageObjects.size}`);
  console.log(`Cover references to move to B2_2: ${coversRepointed}`);
  console.log(`Same-album cover fallbacks: ${albumFallbacks}; tracks without local cover art: ${noArt}`);
  console.log(`Mode: ${apply ? "APPLY" : "DRY RUN — no writes"}`);
  if (!apply) return;

  const tempDir = path.join(config.dataDir, "b2-2-recovery-tmp");
  await mkdir(tempDir, { recursive: true });
  const s3 = new S3Client({
    region: targetConfig.region,
    endpoint: targetConfig.endpoint,
    credentials: { accessKeyId: targetConfig.accessKeyId, secretAccessKey: targetConfig.secretAccessKey },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  const uploaded = new Set<string>();
  const inventory = async () => {
    const found = new Map<string, number>();
    let continuationToken: string | undefined;
    do {
      const page = await s3.send(new ListObjectsV2Command({ Bucket: targetConfig.bucket, ContinuationToken: continuationToken, MaxKeys: 1000 }));
      for (const item of page.Contents ?? []) if (item.Key) found.set(item.Key, Number(item.Size ?? 0));
      continuationToken = page.IsTruncated ? page.NextContinuationToken : undefined;
    } while (continuationToken);
    return found;
  };
  // Listing is Class C; avoid thousands of Class B HEAD requests during a bulk repair.
  const before = await inventory();
  const expectedObjects = new Map<string, number>();
  const putVerified = async (key: string, body: Buffer, contentType: string, cacheControl?: string) => {
    expectedObjects.set(key, body.byteLength);
    if (before.get(key) !== body.byteLength) {
      try {
        await target.put(key, body, contentType, cacheControl);
      } catch (error) {
        throw new Error(`B2_2 PUT failed for ${key} (${body.byteLength} bytes): ${describeUploadError(error)}`);
      }
      uploaded.add(key);
    }
  };

  try {
    await mapLimitFailFast([...imageObjects], 8, async ([key, image]) => {
      await putVerified(key, image.body, image.contentType, CACHE_IMMUTABLE);
      return undefined;
    });
    const encoder = await aacEncoder();
    const rebuilt = await mapLimitFailFast(targetAudioTracks, 8, async (track, index) => {
      const sourceFile = sourceFor.get(track.id)!;
      const tmp = path.join(tempDir, `${track.id}.m4a`);
      try {
        const alreadyUploadedSize = before.get(track.audio.key);
        if (alreadyUploadedSize !== undefined) {
          // A previous resumable run uploaded this whole object atomically. Keep its verified
          // stored hash metadata and use the inventory size; do not encode or upload it again.
          const next: Track = {
            ...(updated.get(track.id) ?? track),
            audio: { ...track.audio, provider: "b2_2", size: alreadyUploadedSize },
            updatedAt: Date.now(),
          };
          expectedObjects.set(track.audio.key, alreadyUploadedSize);
          updated.set(track.id, next);
          if ((index + 1) % 25 === 0) console.log(`Restored ${index + 1}/${targetAudioTracks.length} audio files`);
          return next;
        }
        const bitrateK = Math.max(32, Math.round((track.audio.bitrate ?? 160_000) / 1000));
        const encoded = await encodeAndAnalyze(sourceFile, tmp, track.durationMs, bitrateK, encoder);
        const targetExt = path.extname(track.audio.key).slice(1).toLowerCase();
        if (targetExt !== "m4a" || track.audio.contentType !== "audio/mp4") {
          throw new Error(`Unexpected target format for ${track.title}: ${targetExt}/${track.audio.contentType}`);
        }
        await putVerified(track.audio.key, await readFile(encoded.file), track.audio.contentType);
        const next: Track = {
          ...(updated.get(track.id) ?? track),
          audio: { ...track.audio, provider: "b2_2", size: encoded.size, sha256: encoded.sha256 },
          updatedAt: Date.now(),
        };
        updated.set(track.id, next);
        await rm(encoded.file, { force: true });
        if ((index + 1) % 25 === 0) console.log(`Restored ${index + 1}/${targetAudioTracks.length} audio files`);
        return next;
      } catch (error) {
        throw new Error(`${track.id} ${track.title}: ${describeUploadError(error)}`);
      } finally {
        await rm(tmp, { force: true }).catch(() => undefined);
      }
    });
    if (rebuilt.length !== targetAudioTracks.length) {
      throw new Error(`Audio restore stopped after ${rebuilt.length}/${targetAudioTracks.length} files.`);
    }

    const changedTracks = [...updated.values()];
    const backupDir = path.join(config.dataDir, "exports");
    await mkdir(backupDir, { recursive: true });
    const backupPath = path.join(backupDir, `tracks-before-b2-2-reupload-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
    const backupTemp = `${backupPath}.tmp`;
    await writeFile(backupTemp, `${JSON.stringify({ createdAt: new Date().toISOString(), tracks: changedTracks.map((t) => tracks.find((old) => old.id === t.id)) }, null, 2)}\n`, { flag: "wx", mode: 0o600 });
    await rename(backupTemp, backupPath);

    await db.importBatch({ tracks: changedTracks });
    const actual = await firestore.collection("tracks").get();
    const actualById = new Map(actual.docs.map((doc) => [doc.id, doc.data() as Track]));
    for (const track of changedTracks) {
      const saved = actualById.get(track.id);
      if (!saved || saved.audio.provider !== track.audio.provider || saved.audio.key !== track.audio.key || saved.audio.size !== track.audio.size || saved.audio.sha256 !== track.audio.sha256 || saved.cover?.sm !== track.cover?.sm || saved.cover?.lg !== track.cover?.lg) {
        throw new Error(`Firestore verification failed for ${track.id} (${track.title}). Backup: ${backupPath}`);
      }
    }
    const after = await inventory();
    for (const [key, size] of expectedObjects) {
      if (after.get(key) !== size) throw new Error(`Bucket inventory verification failed: ${key} (${after.get(key) ?? "missing"}/${size} bytes)`);
    }
    const usage = { bytes: [...after.values()].reduce((sum, size) => sum + size, 0), objects: after.size };
    await db.setStorageUsage("b2_2", usage);
    console.log(`Verified ${changedTracks.length} Firestore track updates and ${uploaded.size} uploaded object keys.`);
    console.log(`Replacement bucket usage: ${(usage.bytes / 1024 ** 3).toFixed(2)} GiB across ${usage.objects} objects.`);
    console.log(`Track metadata backup: ${backupPath}`);
  } finally {
    await s3.destroy();
    await rm(tempDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(`B2_2 recovery failed: ${(error as Error).message}`);
  process.exitCode = 1;
});

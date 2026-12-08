/**
 * Merge the Gemini library buckets with Pepper's 30 curated mixes.
 *
 *   npm run playlists:refresh          # validate and preview only
 *   npm run playlists:refresh -- --apply
 *
 * The 18 Gemini buckets are shared playlists; its two named personal slots are updated in place
 * and remain private. Deep Slumber maps to the existing Sleep playlist because the ordered IDs
 * are identical. Shared/private playlists and song metadata are backed up before writes.
 */
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { CatalogTrack, Playlist } from "../src/lib/types";

interface GeminiPlaylist {
  id: string;
  name: string;
  description: string;
  spotify_equivalent?: string;
  source_playlists?: number[];
  track_ids: string[];
}

interface GeminiSource {
  catalog_snapshot: string;
  total_playlists: number;
  total_unique_tracks_included: number;
  total_track_references: number;
  playlists: GeminiPlaylist[];
}

interface ClaudeTrack {
  id: string;
  title: string;
  artist: string;
}

interface ClaudePlaylist {
  name: string;
  description: string;
  tracks: ClaudeTrack[];
}

interface ClaudeSource {
  source: string;
  note: string;
  playlists: ClaudePlaylist[];
}

interface PlanPlaylist {
  id: string;
  name: string;
  sourceName?: string;
  description?: string;
  visibility: "shared" | "private";
  role: "main" | "curated" | "personal";
  sourceFile: string;
  spotifyEquivalent?: string;
  trackCount: number;
  tracks: { id: string; title: string; artist: string }[];
}

const geminiPath = fileURLToPath(new URL("../playlist-data/gemini-main-playlists.json", import.meta.url));
const claudePath = fileURLToPath(new URL("../playlist-data/generated-playlists.json", import.meta.url));
const planPath = fileURLToPath(new URL("../playlist-data/merged-playlists.json", import.meta.url));
const sleepName = "Sleep music for deep sleeping";
const sleepSourceName = "Deep Slumber: Ambient Sleepscapes";
const personalIds = new Set(["pl_a83c715eb3ef48ce", "pl_473f7594753b43b1"]);
const geminiSourceLabel = "generated:gemini-code-1794607892145.json";
const claudeSourceLabel = "generated:pepper_generated_playlists.json";

function normalized(name: string): string {
  return name.normalize("NFKC").trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");
}

function parseFlags(argv: string[]) {
  const allowed = new Set(["--apply", "--dry-run", "--help"]);
  const unknown = argv.filter((arg) => !allowed.has(arg));
  if (unknown.length) throw new Error(`Unknown option${unknown.length > 1 ? "s" : ""}: ${unknown.join(", ")}`);
  if (argv.includes("--apply") && argv.includes("--dry-run")) throw new Error("Choose either --apply or --dry-run.");
  return { apply: argv.includes("--apply"), help: argv.includes("--help") };
}

function printHelp() {
  console.log("Usage: npm run playlists:refresh [-- --dry-run | --apply]");
  console.log("Default is read-only. --apply backs up current playlists before writing the merged plan.");
}

function validateGemini(value: unknown): GeminiSource {
  if (!value || typeof value !== "object") throw new Error("Gemini playlist data must be a JSON object.");
  const source = value as Partial<GeminiSource>;
  if (typeof source.catalog_snapshot !== "string" || !Array.isArray(source.playlists)) throw new Error("Gemini source is missing its snapshot or playlists.");
  if (source.playlists.length !== 20) throw new Error(`Expected 20 Gemini playlists (18 main + 2 personal); found ${source.playlists.length}.`);

  const ids = new Set<string>();
  const names = new Set<string>();
  for (const [i, playlist] of source.playlists.entries()) {
    if (!playlist || typeof playlist.id !== "string" || !playlist.id || typeof playlist.name !== "string" || !playlist.name.trim() || typeof playlist.description !== "string" || !Array.isArray(playlist.track_ids) || !playlist.track_ids.length) {
      throw new Error(`Gemini playlist ${i + 1} has invalid fields.`);
    }
    if (ids.has(playlist.id)) throw new Error(`Gemini source repeats playlist ID ${playlist.id}.`);
    if (names.has(normalized(playlist.name))) throw new Error(`Gemini source repeats playlist name “${playlist.name}”.`);
    ids.add(playlist.id);
    names.add(normalized(playlist.name));
    if (new Set(playlist.track_ids).size !== playlist.track_ids.length) throw new Error(`Gemini playlist “${playlist.name}” has repeated IDs within the list.`);
    if (playlist.track_ids.some((id) => typeof id !== "string" || !/^t[a-f0-9]{15}$/i.test(id))) throw new Error(`Gemini playlist “${playlist.name}” has an invalid track ID.`);
  }

  const personal = source.playlists.filter((playlist) => personalIds.has(playlist.id));
  if (personal.length !== 2) throw new Error("Gemini personal playlist IDs do not match the two existing private slots.");
  if (source.playlists.filter((playlist) => !personalIds.has(playlist.id)).length !== 18) throw new Error("Gemini source must contain exactly 18 main playlists.");
  const trackIds = source.playlists.flatMap((playlist) => playlist.track_ids);
  if (source.total_playlists !== source.playlists.length || source.total_track_references !== trackIds.length || source.total_unique_tracks_included !== new Set(trackIds).size) {
    throw new Error("Gemini summary counts do not match the corrected playlist data.");
  }
  return source as GeminiSource;
}

function validateClaude(value: unknown): ClaudeSource {
  if (!value || typeof value !== "object") throw new Error("Curated playlist data must be a JSON object.");
  const source = value as Partial<ClaudeSource>;
  if (typeof source.source !== "string" || !Array.isArray(source.playlists) || source.playlists.length !== 30) throw new Error("Expected the 30-playlist curated source.");
  const names = new Set<string>();
  for (const playlist of source.playlists) {
    if (!playlist || typeof playlist.name !== "string" || !playlist.name.trim() || typeof playlist.description !== "string" || !Array.isArray(playlist.tracks) || !playlist.tracks.length) throw new Error("Curated source contains an invalid playlist.");
    if (names.has(normalized(playlist.name))) throw new Error(`Curated source repeats playlist name “${playlist.name}”.`);
    names.add(normalized(playlist.name));
    const ids = playlist.tracks.map((track) => track.id);
    if (ids.some((id) => typeof id !== "string" || !/^t[a-f0-9]{15}$/i.test(id)) || new Set(ids).size !== ids.length) throw new Error(`Curated playlist “${playlist.name}” has invalid or repeated track IDs.`);
  }
  return source as ClaudeSource;
}

function sameTrackIds(a: string[], b: string[]): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function sameSharedContent(a: Playlist | null, b: Playlist): boolean {
  return Boolean(a?.shared === true && a.name === b.name && a.description === b.description && a.source === b.source && a.ownerUid === b.ownerUid && sameTrackIds(a.trackIds, b.trackIds));
}

function samePrivateContent(a: Playlist | null, b: Playlist): boolean {
  return Boolean(a && a.shared !== true && a.name === b.name && a.description === b.description && a.source === b.source && a.ownerUid === b.ownerUid && sameTrackIds(a.trackIds, b.trackIds));
}

async function writeJsonAtomic(output: string, data: unknown): Promise<void> {
  await mkdir(path.dirname(output), { recursive: true });
  const temp = `${output}.${process.pid}.tmp`;
  await writeFile(temp, `${JSON.stringify(data, null, 2)}\n`, { flag: "w" });
  await rename(temp, output);
}

async function writeBackup(dataDir: string, data: unknown): Promise<string> {
  const directory = path.join(dataDir, "exports");
  await mkdir(directory, { recursive: true });
  const base = `playlists-before-merged-refresh-${new Date().toISOString().replace(/[:.]/g, "-")}`;
  const output = path.join(directory, `${base}.json`);
  await writeJsonAtomic(output, data);
  return output;
}

async function main() {
  const { apply, help } = parseFlags(process.argv.slice(2));
  if (help) return printHelp();
  try {
    process.loadEnvFile?.(".env.local");
  } catch {
    // Without .env.local, Pepper uses its local JSON database.
  }

  const gemini = validateGemini(JSON.parse(await readFile(geminiPath, "utf8")) as unknown);
  const claude = validateClaude(JSON.parse(await readFile(claudePath, "utf8")) as unknown);
  const [{ config, describeBackends }, { repo }, { playlistIdFor }] = await Promise.all([
    import("../src/lib/server/env"),
    import("../src/lib/server/db"),
    import("../src/lib/import/order"),
  ]);
  const db = await repo();
  const catalog = await db.getCatalog();
  const catalogTrackById = new Map<string, CatalogTrack>(catalog.tracks.map((track) => [track.id, track]));
  const missingIds = new Set<string>();
  const mainGemini = gemini.playlists.filter((playlist) => !personalIds.has(playlist.id));
  const personalGemini = gemini.playlists.filter((playlist) => personalIds.has(playlist.id));
  const mainBuckets = new Set<string>();
  for (const playlist of mainGemini) {
    for (const trackId of playlist.track_ids) {
      if (mainBuckets.has(trackId)) throw new Error(`Gemini main buckets are not disjoint; repeated ID ${trackId}.`);
      mainBuckets.add(trackId);
      if (!catalogTrackById.has(trackId)) missingIds.add(trackId);
    }
  }
  let personalOverlap = 0;
  for (const playlist of personalGemini) {
    for (const trackId of playlist.track_ids) {
      if (mainBuckets.has(trackId)) personalOverlap++;
      if (!catalogTrackById.has(trackId)) missingIds.add(trackId);
    }
  }
  for (const playlist of claude.playlists) {
    for (const track of playlist.tracks) {
      if (!catalogTrackById.has(track.id)) missingIds.add(track.id);
    }
  }
  if (missingIds.size) throw new Error(`Sources reference ${missingIds.size} track IDs missing from the catalog: ${[...missingIds].slice(0, 12).join(", ")}`);

  const currentPlaylists = catalog.playlists ?? [];
  const currentShared = currentPlaylists.filter((playlist) => playlist.shared === true);
  const currentById = new Map(currentPlaylists.map((playlist) => [playlist.id, playlist]));
  const sleepMatches = currentShared.filter((playlist) => normalized(playlist.name) === normalized(sleepName));
  if (sleepMatches.length !== 1) throw new Error(`Expected exactly one existing shared “${sleepName}”; found ${sleepMatches.length}.`);
  const sleepPlaylist = sleepMatches[0];
  const deepSlumber = mainGemini.find((playlist) => normalized(playlist.name) === normalized(sleepSourceName));
  if (!deepSlumber || !sameTrackIds(deepSlumber.track_ids, sleepPlaylist.trackIds)) {
    throw new Error(`Gemini “${sleepSourceName}” no longer matches the preserved “${sleepName}” playlist.`);
  }

  const originalSharedById = new Map(currentShared.map((playlist) => [playlist.id, playlist]));
  const mainShared: Playlist[] = [];
  for (const source of mainGemini) {
    if (source.id === deepSlumber.id) continue;
    const existing = await db.getPlaylist(source.id);
    if (existing && existing.shared !== true) throw new Error(`Gemini playlist ID ${source.id} belongs to a private playlist; no changes were made.`);
    if (existing?.shared) originalSharedById.set(existing.id, existing);
    mainShared.push({
      id: source.id,
      ownerUid: sleepPlaylist.ownerUid,
      ownerName: sleepPlaylist.ownerName,
      name: source.name,
      description: source.description,
      trackIds: source.track_ids,
      createdAt: existing?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
      shared: true,
      source: geminiSourceLabel,
    });
  }

  const curatedShared: Playlist[] = [];
  for (const source of claude.playlists) {
    const id = playlistIdFor(source.name);
    const existing = await db.getPlaylist(id);
    if (existing && existing.shared !== true) throw new Error(`Curated playlist ID ${id} belongs to a private playlist; no changes were made.`);
    if (existing?.shared) originalSharedById.set(existing.id, existing);
    curatedShared.push({
      id,
      ownerUid: sleepPlaylist.ownerUid,
      ownerName: sleepPlaylist.ownerName,
      name: source.name,
      description: source.description,
      trackIds: source.tracks.map((track) => track.id),
      createdAt: existing?.createdAt ?? Date.now(),
      updatedAt: Date.now(),
      shared: true,
      source: claudeSourceLabel,
    });
  }

  const personalSnapshots: Playlist[] = [];
  const personalUpdates: Playlist[] = [];
  for (const source of personalGemini) {
    const existing = await db.getPlaylist(source.id);
    if (!existing) throw new Error(`Expected existing personal playlist ${source.id} (“${source.name}”); no changes were made.`);
    if (existing.shared === true) throw new Error(`Personal playlist ${source.id} is currently shared; refusing to change its visibility.`);
    const next: Playlist = {
      ...existing,
      name: source.name,
      description: source.description,
      trackIds: source.track_ids,
      updatedAt: Date.now(),
      source: geminiSourceLabel,
    };
    // Protect any existing non-empty user playlist if the script is re-run after manual edits.
    if (existing.trackIds.length && !samePrivateContent(existing, next)) {
      throw new Error(`Personal playlist “${existing.name}” is no longer empty or source-matched; refusing to overwrite it.`);
    }
    personalSnapshots.push(existing);
    personalUpdates.push(next);
  }

  const desiredShared = [sleepPlaylist, ...mainShared, ...curatedShared];
  const desiredIds = new Set(desiredShared.map((playlist) => playlist.id));
  if (desiredIds.size !== desiredShared.length) throw new Error("The merged plan contains a shared playlist ID collision.");
  const nameSet = new Set<string>();
  for (const playlist of desiredShared) {
    const key = normalized(playlist.name);
    if (nameSet.has(key)) throw new Error(`Merged shared plan repeats playlist name “${playlist.name}”.`);
    nameSet.add(key);
  }
  const toDelete = currentShared.filter((playlist) => !desiredIds.has(playlist.id));
  const changedShared = [...mainShared, ...curatedShared].filter((playlist) => {
    const current = currentById.get(playlist.id) ?? originalSharedById.get(playlist.id) ?? null;
    return !sameSharedContent(current, playlist);
  });
  const changedPrivate = personalUpdates.filter((playlist) => {
    const current = personalSnapshots.find((original) => original.id === playlist.id) ?? null;
    return !samePrivateContent(current, playlist);
  });

  const titleArtist = (id: string) => {
    const track = catalogTrackById.get(id)!;
    return {
      id,
      title: track.title,
      artist: track.artists.map((artist) => artist.name).filter(Boolean).join(", ") || track.albumArtist?.name || "Unknown artist",
    };
  };
  const enrich = (playlist: Playlist, role: PlanPlaylist["role"], sourceFile: string, sourceName?: string, spotifyEquivalent?: string): PlanPlaylist => ({
    id: playlist.id,
    name: playlist.name,
    ...(sourceName ? { sourceName } : {}),
    ...(playlist.description ? { description: playlist.description } : {}),
    visibility: playlist.shared ? "shared" : "private",
    role,
    sourceFile,
    ...(spotifyEquivalent ? { spotifyEquivalent } : {}),
    trackCount: playlist.trackIds.length,
    tracks: playlist.trackIds.map(titleArtist),
  });
  const planLists: PlanPlaylist[] = [];
  for (const source of mainGemini) {
    if (source.id === deepSlumber.id) {
      planLists.push(enrich(sleepPlaylist, "main", "gemini-main-playlists.json", source.name, source.spotify_equivalent));
    } else {
      const playlist = mainShared.find((item) => item.id === source.id)!;
      planLists.push(enrich(playlist, "main", "gemini-main-playlists.json", undefined, source.spotify_equivalent));
    }
  }
  for (const source of claude.playlists) {
    const playlist = curatedShared.find((item) => item.name === source.name)!;
    planLists.push(enrich(playlist, "curated", "generated-playlists.json"));
  }
  for (const source of personalGemini) {
    const playlist = personalUpdates.find((item) => item.id === source.id)!;
    planLists.push(enrich(playlist, "personal", "gemini-main-playlists.json"));
  }
  const mergedIds = new Set(planLists.flatMap((playlist) => playlist.tracks.map((track) => track.id)));
  const unassignedTracks = catalog.tracks.filter((track) => !mergedIds.has(track.id)).map((track) => ({ id: track.id, title: track.title, artist: track.artists.map((artist) => artist.name).join(", ") || track.albumArtist?.name || "Unknown artist" }));
  const plan = {
    generatedAt: new Date().toISOString(),
    sources: {
      gemini: gemini.catalog_snapshot,
      curated: claude.source,
    },
    counts: {
      actualPlaylists: planLists.length,
      sharedPlaylists: desiredShared.length,
      privatePlaylists: personalUpdates.length,
      catalogTracks: catalog.tracks.length,
      distinctTrackIdsInPlan: mergedIds.size,
      totalPlaylistTrackEntries: planLists.reduce((sum, playlist) => sum + playlist.trackCount, 0),
      geminiMainBucketPlaylists: mainGemini.length,
      geminiMainBucketDistinctTracks: mainBuckets.size,
      geminiPersonalPlaylists: personalGemini.length,
      geminiPersonalReferencesOverlappingMain: personalOverlap,
      claudeCuratedPlaylists: curatedShared.length,
      unassignedCatalogTracks: unassignedTracks.length,
    },
    notes: [
      "Every track title and artist is read from Pepper's current catalog by track ID.",
      "Gemini's 18 main genre buckets are mutually disjoint. The 41 repeated references are intentional overlaps between those buckets and the two private personal selections.",
      `Gemini “${sleepSourceName}” is mapped to the existing “${sleepName}” playlist because its ordered track IDs match exactly; the existing playlist remains unchanged.`,
    ],
    unassignedTracks,
    playlists: planLists,
  };

  const backend = describeBackends();
  console.log(`Target: ${backend.db === "firestore" ? "Firestore" : "local JSON database"} (${db.kind})`);
  console.log(`Catalog: ${catalog.tracks.length.toLocaleString()} tracks; Gemini source IDs present: yes; Claude source IDs present: yes`);
  console.log(`Merged plan: ${planLists.length} playlists · ${desiredShared.length} shared · ${personalUpdates.length} private · ${mergedIds.size} distinct track IDs`);
  console.log(`Gemini: ${mainGemini.length} main buckets (${mainBuckets.size} disjoint tracks), ${personalGemini.length} personal slots (${personalOverlap} intentional overlaps)`);
  console.log(`Sleep mapping: existing “${sleepName}” kept unchanged; Gemini “${sleepSourceName}” is identical by ordered IDs`);
  console.log(`Writes: ${changedShared.length} shared playlists · ${changedPrivate.length} private playlists · remove ${toDelete.length} obsolete shared playlists`);
  if (unassignedTracks.length) console.log(`Unassigned catalog tracks: ${unassignedTracks.map((track) => `${track.title} — ${track.artist}`).join("; ")}`);
  console.log(`Merged review file: ${planPath}`);
  console.log(`Mode: ${apply ? "APPLY" : "DRY RUN — no writes"}`);
  if (!apply) return;

  const backupPath = await writeBackup(config.dataDir, {
    createdAt: new Date().toISOString(),
    repo: db.kind,
    currentSharedPlaylists: [...originalSharedById.values()],
    personalPlaylists: personalSnapshots,
  });
  console.log(`Backup: ${backupPath}`);
  await writeJsonAtomic(planPath, plan);

  try {
    for (const playlist of changedShared) await db.savePlaylist(playlist);
    for (const playlist of changedPrivate) await db.savePlaylist(playlist);
    for (const playlist of toDelete) await db.deletePlaylist(playlist.id, true);

    const after = await db.getCatalog();
    const afterShared = (after.playlists ?? []).filter((playlist) => playlist.shared === true);
    const afterSharedById = new Map(afterShared.map((playlist) => [playlist.id, playlist]));
    if (afterShared.length !== desiredShared.length || [...desiredIds].some((id) => !afterSharedById.has(id))) {
      throw new Error(`Shared playlist verification failed: expected ${desiredShared.length}, found ${afterShared.length}.`);
    }
    for (const playlist of [...mainShared, ...curatedShared]) {
      if (!sameSharedContent(afterSharedById.get(playlist.id) ?? null, playlist)) throw new Error(`Shared playlist verification failed for “${playlist.name}”.`);
    }
    const afterSleep = afterSharedById.get(sleepPlaylist.id);
    if (!afterSleep || JSON.stringify(afterSleep) !== JSON.stringify(sleepPlaylist)) throw new Error(`The preserved “${sleepName}” playlist changed.`);
    for (const playlist of personalUpdates) {
      const actual = await db.getPlaylist(playlist.id);
      if (!samePrivateContent(actual, playlist)) throw new Error(`Private playlist verification failed for “${playlist.name}”.`);
    }
    const beforeTrackIds = new Set(catalog.tracks.map((track) => track.id));
    const afterTrackIds = new Set(after.tracks.map((track) => track.id));
    if (beforeTrackIds.size !== afterTrackIds.size || [...beforeTrackIds].some((id) => !afterTrackIds.has(id))) throw new Error("The catalog track ID set changed during playlist refresh.");
    console.log(`Verified: ${afterShared.length} shared playlists, ${personalUpdates.length} private lists filled, Sleep preserved, ${after.tracks.length.toLocaleString()} unchanged catalog songs.`);
    console.log(`Merged review file written: ${planPath}`);
  } catch (error) {
    const rollbackErrors: string[] = [];
    for (const playlist of [...mainShared, ...curatedShared]) {
      if (originalSharedById.has(playlist.id)) continue;
      try {
        const current = await db.getPlaylist(playlist.id);
        if (current?.shared) await db.deletePlaylist(playlist.id, true);
      } catch (rollbackError) {
        rollbackErrors.push(`cleanup ${playlist.id}: ${(rollbackError as Error).message}`);
      }
    }
    for (const playlist of originalSharedById.values()) {
      try {
        await db.savePlaylist(playlist);
      } catch (rollbackError) {
        rollbackErrors.push(`restore ${playlist.id}: ${(rollbackError as Error).message}`);
      }
    }
    for (const playlist of personalSnapshots) {
      try {
        await db.savePlaylist(playlist);
      } catch (rollbackError) {
        rollbackErrors.push(`restore private ${playlist.id}: ${(rollbackError as Error).message}`);
      }
    }
    const rollbackMessage = rollbackErrors.length ? ` Rollback errors: ${rollbackErrors.join("; ")}.` : " Original playlists restored.";
    throw new Error(`Merged playlist refresh failed: ${(error as Error).message}.${rollbackMessage} Backup: ${backupPath}`);
  }
}

main().catch((error) => {
  console.error(`\n${(error as Error).message}`);
  process.exitCode = 1;
});

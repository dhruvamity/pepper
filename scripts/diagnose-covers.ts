/** Read-only check of cover metadata and the storage buckets referenced by the live catalog. */
import type { CatalogTrack } from "../src/lib/types";
import { parseMediaRef } from "../src/lib/util";

async function main() {
  try {
    process.loadEnvFile?.(".env.local");
  } catch {
    // Without .env.local, use local JSON mode.
  }
  const [{ repo }, { providers, provider }] = await Promise.all([
    import("../src/lib/server/db"),
    import("../src/lib/server/storage"),
  ]);
  const catalog = await (await repo()).getCatalog();
  const images = new Map<string, { key: string; trackId: string; title: string }[]>();
  const withoutMetadata: { id: string; title: string; artists: string }[] = [];
  for (const track of catalog.tracks as CatalogTrack[]) {
    if (!track.cover) {
      withoutMetadata.push({ id: track.id, title: track.title, artists: track.artists.map((artist) => artist.name).join(", ") });
      continue;
    }
    for (const size of ["sm", "lg"] as const) {
      const ref = parseMediaRef(track.cover[size]);
      if (!ref) continue;
      const rows = images.get(ref.provider) ?? [];
      if (!rows.some((row) => row.key === ref.key)) rows.push({ key: ref.key, trackId: track.id, title: track.title });
      images.set(ref.provider, rows);
    }
  }

  const health = await Promise.all(providers().map(async (storage) => {
    const result: { id: string; kind: string; imageRefs: number; ping?: string; imageObject?: string; imageProbe?: string } = {
      id: storage.id,
      kind: storage.kind,
      imageRefs: images.get(storage.id)?.length ?? 0,
    };
    const ping = (storage as typeof storage & { ping?: () => Promise<void> }).ping;
    if (ping) {
      try {
        await ping.call(storage);
        result.ping = "ok";
      } catch (error) {
        const e = error as Error & { Code?: string; code?: string; $metadata?: { httpStatusCode?: number } };
        result.ping = `${e.name}${e.Code || e.code ? `/${e.Code ?? e.code}` : ""}${e.$metadata?.httpStatusCode ? `/${e.$metadata.httpStatusCode}` : ""}: ${e.message}`;
      }
    }
    const sample = images.get(storage.id)?.[0];
    if (sample) {
      result.imageObject = sample.key;
      try {
        const head = await provider(storage.id)?.head(sample.key);
        result.imageProbe = head ? `ok (${head.contentType ?? "unknown type"}, ${head.size} bytes)` : "not found (404)";
      } catch (error) {
        const e = error as Error & { Code?: string; code?: string; $metadata?: { httpStatusCode?: number } };
        result.imageProbe = `${e.name}${e.Code || e.code ? `/${e.Code ?? e.code}` : ""}${e.$metadata?.httpStatusCode ? `/${e.$metadata.httpStatusCode}` : ""}: ${e.message}`;
      }
    }
    return result;
  }));

  console.log(JSON.stringify({
    catalogTracks: catalog.tracks.length,
    tracksWithCoverMetadata: catalog.tracks.length - withoutMetadata.length,
    tracksWithoutCoverMetadata: withoutMetadata,
    uniqueCoverObjectsByProvider: Object.fromEntries([...images].map(([id, refs]) => [id, refs.length])),
    storageHealth: health,
  }, null, 2));
}

main().catch((error) => {
  console.error(`Cover diagnosis failed: ${(error as Error).message}`);
  process.exitCode = 1;
});

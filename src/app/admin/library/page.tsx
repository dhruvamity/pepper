"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { useSWRConfig } from "swr";
import { TrackForm, cleanMeta, type EditableMeta } from "@/components/admin/track-form";
import { EditIcon, SearchIcon, TrashIcon } from "@/components/icons";
import { Button, buttonClass } from "@/components/kit/button";
import { Plate } from "@/components/kit/plate";
import { Segmented } from "@/components/kit/segmented";
import { Cover } from "@/components/ui/cover";
import { Sheet } from "@/components/ui/sheet";
import { api, uploadBlob } from "@/lib/client/api";
import { artistImage, useCatalog, usePopularity } from "@/lib/client/catalog";
import { toast } from "@/lib/client/toast";
import { lyricsFromText, processCover, type CoverAsset } from "@/lib/client/upload/process";
import { languageName } from "@/lib/metadata/language";
import type { Lyrics, ProviderId, Track } from "@/lib/types";
import { fold, formatBytes, formatDuration, providerName } from "@/lib/util";

/** Songs without genre/language details yet (e.g. uploaded before autoplay used them). */
function EnrichBanner({ missing }: { missing: number }) {
  const { mutate } = useSWRConfig();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  if (!missing && !busy) return null;
  const run = async () => {
    setBusy(true);
    setProgress({ done: 0, total: missing });
    try {
      for (;;) {
        const r = await api<{ updated: unknown[]; failed: number; remaining: { tracks: number; artists: number } }>("/api/admin/enrich", { body: { limit: 4 } });
        setProgress((p) => ({ done: p.done + r.updated.length, total: p.total }));
        if (!r.remaining.tracks && !r.remaining.artists) break;
        if (!r.updated.length && r.failed) {
          toast("Apple's catalog is busy. Try again in a minute.", "error");
          break;
        }
      }
      await mutate("/api/catalog");
      toast("Genres and languages filled in", "success");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Plate className="mt-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm">
      <p className="min-w-0 flex-1 text-subdued">
        {busy
          ? `Looking up genres and languages… ${progress.done} of ${progress.total} songs`
          : `${missing} ${missing === 1 ? "song doesn't" : "songs don't"} have genre and language details yet. Autoplay uses them to pick songs that fit.`}
      </p>
      <Button size="sm" disabled={busy} onClick={run}>
        {busy ? "Working…" : "Fill them in"}
      </Button>
    </Plate>
  );
}

type Upload = { provider: ProviderId; key: string; contentType: string; upload: { url: string; method: string; headers: Record<string, string> } | null };

async function uploadImage(asset: CoverAsset, purpose: "cover" | "artist", targetId: string) {
  const init = await api<{ uploadId: string; cover: Record<"sm" | "lg", Upload> }>("/api/admin/uploads", {
    body: { target: { kind: purpose === "artist" ? "artist" : "track", id: targetId }, cover: { hash: asset.hash, ext: asset.ext, purpose, sm: { size: asset.sm.size }, lg: { size: asset.lg.size } } },
  });
  const newObjects: { provider: ProviderId; key: string; size: number; contentType: string }[] = [];
  for (const size of ["sm", "lg"] as const) {
    const t = init.cover[size];
    if (t.upload) {
      await uploadBlob(t.upload, asset[size]);
      newObjects.push({ provider: t.provider, key: t.key, size: asset[size].size, contentType: t.contentType });
    }
  }
  const obj = (s: "sm" | "lg") => ({ provider: init.cover[s].provider, key: init.cover[s].key, size: asset[s].size, contentType: init.cover[s].contentType });
  return { uploadId: init.uploadId, image: { sm: obj("sm"), lg: obj("lg"), color: asset.color }, newObjects };
}

function lyricsToText(l: Lyrics | null): string {
  if (!l) return "";
  if (l.synced?.length) {
    return l.synced
      .map((x) => {
        const m = Math.floor(x.t / 60000);
        const s = ((x.t % 60000) / 1000).toFixed(2).padStart(5, "0");
        return `[${String(m).padStart(2, "0")}:${s}]${x.text}`;
      })
      .join("\n");
  }
  return l.plain ?? "";
}

function Editor({ id, open, onClose }: { id: string; open: boolean; onClose: () => void }) {
  const { mutate } = useSWRConfig();
  const [track, setTrack] = useState<Track | null>(null);
  const [meta, setMeta] = useState<EditableMeta | null>(null);
  const [lyrics, setLyrics] = useState("");
  const [origLyrics, setOrigLyrics] = useState("");
  const [cover, setCover] = useState<CoverAsset | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ track: Track; lyrics: Lyrics | null }>(`/api/admin/tracks/${id}`)
      .then(({ track, lyrics }) => {
        setTrack(track);
        setMeta({
          title: track.title,
          subtitle: track.subtitle,
          artists: track.artists.map((a) => a.name),
          albumArtist: track.albumArtist?.name,
          album: track.album.title,
          film: track.film,
          genres: track.genres,
          year: track.year,
          releaseDate: track.releaseDate,
          trackNo: track.trackNo,
          trackTotal: track.trackTotal,
          discNo: track.discNo,
          label: track.label,
          copyright: track.copyright,
          explicit: track.explicit,
          composers: track.composers ?? [],
          lyricists: track.lyricists ?? [],
          language: track.language,
          isrc: track.isrc,
        });
        const text = lyricsToText(lyrics);
        setLyrics(text);
        setOrigLyrics(text);
      })
      .catch((e) => toast(e.message, "error"));
  }, [id]);

  const save = async () => {
    if (!meta) return;
    setBusy(true);
    try {
      let coverPatch = {};
      if (cover) {
        const up = await uploadImage(cover, "cover", id);
        coverPatch = { uploadId: up.uploadId, cover: up.image, newObjects: up.newObjects };
      }
      const lyricsPatch = lyrics !== origLyrics ? { lyrics: lyrics.trim() ? lyricsFromText(lyrics) : null } : {};
      await api(`/api/admin/tracks/${id}`, { method: "PATCH", body: { ...cleanMeta(meta), ...coverPatch, ...lyricsPatch } });
      await mutate("/api/catalog");
      await mutate(`/api/tracks/${id}`);
      toast("Saved", "success");
      onClose();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  const del = async () => {
    if (!track || !confirm(`Delete “${track.title}” from the library? The audio file is removed from storage.`)) return;
    setBusy(true);
    try {
      await api(`/api/admin/tracks/${id}`, { method: "DELETE" });
      await mutate("/api/catalog");
      toast("Deleted");
      onClose();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onClose={onClose} label="Edit track" wide>
      <div className="p-5">
        <h2 className="text-xl font-semibold">Edit details</h2>
        {!meta || !track ? (
          <div className="mt-4 h-60 animate-pulse rounded-control bg-well" />
        ) : (
          <>
            <div className="mt-4 flex items-center gap-4">
              <div className="h-24 w-24 shrink-0 overflow-hidden rounded-cover bg-well">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {cover ? <img src={cover.previewUrl} alt="" className="h-full w-full object-cover" /> : <Cover image={track.cover} className="h-24 w-24" />}
              </div>
              <div className="min-w-0 text-sm">
                <label className={buttonClass({ variant: "ghost", size: "sm", className: "cursor-pointer focus-within:outline-2 focus-within:outline-accent" })}>
                  Replace artwork
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (f) setCover(await processCover(f));
                    }}
                  />
                </label>
                <p className="meta mt-2 text-xs text-subdued">
                  {[track.audio.codec, track.audio.bitrate && `${Math.round(track.audio.bitrate / 1000)} kbps`, formatDuration(track.durationMs), formatBytes(track.audio.size)].filter(Boolean).join(" · ")}
                </p>
                <p className="mt-0.5 text-xs text-subdued">Stored on {providerName(track.audio.provider)}</p>
                <p className="mt-1 break-all text-xs text-subdued">Original tag: {track.rawTitle}</p>
              </div>
            </div>
            <div className="mt-5">
              <TrackForm value={meta} onChange={setMeta} />
            </div>
            <label className="mt-4 block">
              <span className="eyebrow mb-1.5 block">Lyrics</span>
              <span className="mb-1.5 block text-xs text-subdued">Paste plain text, or LRC ([mm:ss.xx] line) for synced lyrics.</span>
              <textarea value={lyrics} onChange={(e) => setLyrics(e.target.value)} rows={6} className="field meta p-3 text-xs" />
            </label>
            <div className="mt-5 flex items-center justify-between gap-3">
              <Button variant="danger" icon={<TrashIcon size={16} />} onClick={del} disabled={busy}>
                Delete
              </Button>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={onClose}>
                  Cancel
                </Button>
                <Button variant="primary" onClick={save} disabled={busy}>
                  {busy ? "Saving…" : "Save"}
                </Button>
              </div>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}

function LibraryInner() {
  const { mutate } = useSWRConfig();
  // The library being managed is Pepper's own, whichever mode the app is in.
  const { catalog } = useCatalog("pepper");
  const { data: pop } = usePopularity();
  const params = useSearchParams();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<"tracks" | "artists">("tracks");
  const editing = params.get("edit");
  const rows = useMemo(() => {
    const list = catalog?.tracks ?? [];
    const f = fold(q);
    return f ? list.filter((t) => fold(`${t.title} ${t.artists.map((a) => a.name).join(" ")} ${t.album.title} ${t.genres.join(" ")}`).includes(f)) : list;
  }, [catalog, q]);
  const artists = useMemo(() => [...(catalog?.artists.values() ?? [])].sort((a, b) => a.name.localeCompare(b.name)), [catalog]);
  // Each opening gets a fresh editor; the closed one stays mounted so its sheet can animate out.
  const [editor, setEditor] = useState({ id: editing, session: 0, open: Boolean(editing) });
  if (editing && (!editor.open || editor.id !== editing)) setEditor({ id: editing, session: editor.session + 1, open: true });
  if (!editing && editor.open) setEditor({ ...editor, open: false });

  return (
    <div className="px-4 pb-6 sm:px-6">
      <h2 className="sr-only">Library</h2>
      <div className="flex flex-wrap items-center gap-3">
        <label className="field flex h-10 max-w-sm items-center gap-2 rounded-full! px-4 text-subdued">
          <SearchIcon size={16} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by title, artist, album or genre" aria-label="Filter songs" className="h-full min-w-0 flex-1 bg-transparent text-sm text-essential outline-none placeholder:text-subdued" />
        </label>
        <Segmented label="Show" options={[{ value: "tracks", label: "Songs" }, { value: "artists", label: "Artists" }]} value={tab} onChange={setTab} />
        <span className="meta text-xs text-subdued">{tab === "tracks" ? `${rows.length} songs` : `${artists.length} artists`}</span>
      </div>
      <EnrichBanner missing={catalog?.tracks.filter((t) => !t.enrichedAt).length ?? 0} />

      {tab === "tracks" ? (
        <Plate className="mt-4 overflow-hidden">
          {/* The table scrolls inside its own box, so the header can stay put in both directions. */}
          <div tabIndex={0} role="region" aria-label="Songs" className="scroll-area max-h-[70dvh] overflow-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="sticky top-0 z-10 bg-elevated shadow-[0_1px_0_var(--color-hair)]">
                <tr className="eyebrow">
                  <th className="py-3 pl-4 pr-3 font-medium">Title</th>
                  <th className="py-3 pr-3 font-medium">Album</th>
                  <th className="py-3 pr-3 font-medium">Genre · language</th>
                  <th className="py-3 pr-3 text-right font-medium">Time</th>
                  <th className="py-3 pr-3 text-right font-medium">Year</th>
                  <th className="py-3 pr-3 text-right font-medium">Plays</th>
                  <th className="py-3 pr-3 font-medium">Added</th>
                  <th className="py-3 pr-3 font-medium">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((t) => (
                  <tr key={t.id} className="border-t border-hair hover:bg-well">
                    <td className="py-2 pl-4 pr-3">
                      <div className="flex items-center gap-3">
                        <Cover image={t.cover} className="h-10 w-10 shrink-0" />
                        <div className="min-w-0 max-w-[240px]">
                          <div className="truncate font-semibold">{t.title}</div>
                          <div className="truncate text-xs text-subdued">{t.artists.map((a) => a.name).join(", ")}</div>
                        </div>
                      </div>
                    </td>
                    <td className="max-w-[200px] truncate py-2 pr-3 text-subdued">{t.album.title}</td>
                    <td className="py-2 pr-3 text-subdued">{[t.genres.join(", "), languageName(t.language)].filter(Boolean).join(" · ") || "—"}</td>
                    <td className="meta py-2 pr-3 text-right text-subdued">{formatDuration(t.durationMs)}</td>
                    <td className="meta py-2 pr-3 text-right text-subdued">{t.year ?? "—"}</td>
                    <td className="meta py-2 pr-3 text-right text-subdued">{pop?.[t.id]?.plays ?? 0}</td>
                    <td className="meta py-2 pr-3 text-subdued">{new Date(t.createdAt).toLocaleDateString()}</td>
                    <td className="py-2 pr-3 text-right">
                      <Button size="sm" variant="ghost" icon={<EditIcon size={13} />} aria-label={`Edit ${t.title}`} onClick={() => router.replace(`/admin/library?edit=${t.id}`)}>
                        Edit
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length && <p className="py-10 text-center text-subdued">No songs match.</p>}
          </div>
        </Plate>
      ) : (
        <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {artists.map((a) => (
            <Plate as="li" key={a.id} className="flex items-center gap-3 p-3">
              <Cover image={artistImage(a)} className="h-14 w-14 shrink-0" rounded="rounded-full" kind="artist" />
              <div className="min-w-0 flex-1">
                <div className="truncate font-semibold">{a.name}</div>
                <div className="text-xs text-subdued">
                  <span className="meta">{a.trackIds.length}</span> songs · {a.image ? "photo set" : "using album art"}
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className={buttonClass({ size: "sm", className: "cursor-pointer focus-within:outline-2 focus-within:outline-accent" })}>
                  Upload<span className="sr-only"> a photo of {a.name}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="sr-only"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      try {
                        const up = await uploadImage(await processCover(f), "artist", a.id);
                        await api(`/api/admin/artists/${a.id}`, { method: "PATCH", body: { uploadId: up.uploadId, image: up.image, newObjects: up.newObjects } });
                        await mutate("/api/catalog");
                        toast("Artist photo updated", "success");
                      } catch (err) {
                        toast((err as Error).message, "error");
                      }
                    }}
                  />
                </label>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={async () => {
                    try {
                      await api(`/api/admin/artists/${a.id}`, { method: "PATCH", body: { refetchImage: true } });
                      await mutate("/api/catalog");
                      toast("Found a photo", "success");
                    } catch (err) {
                      toast((err as Error).message, "error");
                    }
                  }}
                >
                  Find<span className="sr-only"> a photo of {a.name}</span>
                </Button>
              </div>
            </Plate>
          ))}
        </ul>
      )}
      {editor.id && <Editor key={editor.session} id={editor.id} open={editor.open} onClose={() => router.replace("/admin/library")} />}
    </div>
  );
}

export default function AdminLibraryPage() {
  return (
    <Suspense>
      <LibraryInner />
    </Suspense>
  );
}

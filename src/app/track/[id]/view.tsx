"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import useSWR from "swr";
import { HeartIcon, MoreIcon } from "@/components/icons";
import { Plate } from "@/components/kit/plate";
import { LyricsView, useLyrics } from "@/components/player/lyrics";
import { Section } from "@/components/ui/cards";
import { CollectionHeader, CollectionTopBar, EmptyState, PageSkeleton } from "@/components/ui/collection";
import { Cover } from "@/components/ui/cover";
import { AudioFeatureBars } from "@/components/ui/audio-features";
import { AlbumCard } from "@/components/ui/media";
import { TunePanel } from "@/components/ui/tune-panel";
import { SlidersIcon } from "@/components/icons";
import { tuneKey, useTune } from "@/lib/client/tune";
import { isTuned, tuneParams } from "@/lib/recs/tune";
import { IconButton, PlayButton } from "@/components/ui/play-button";
import { TrackRow } from "@/components/ui/track-row";
import { fetcher } from "@/lib/client/api";
import { artistImage, useCatalog } from "@/lib/client/catalog";
import { useLibraryActions } from "@/lib/client/me";
import { usePlayer } from "@/lib/client/player/store";
import { useUI } from "@/lib/client/ui";
import { formatDuration, glowHue } from "@/lib/util";

/** Song page: header plate, lyrics, artist, audio features as meters and similar songs. */
export function TrackView() {
  const { id } = useParams<{ id: string }>();
  const { catalog, isLoading } = useCatalog();
  const t = catalog?.byId.get(id);
  const { data: full } = useLyrics(id);
  const [tuning, setTuning] = useState(false);
  const [tune] = useTune(tuneKey({ type: "radio", id })!);
  const radioQuery = new URLSearchParams({ mode: "radio", limit: "10", seeds: id, ...tuneParams(tune) });
  const { data: radio } = useSWR<{ items: { id: string; reason: string }[] }>(t ? `/api/radio?${radioQuery}` : null, fetcher, { revalidateOnFocus: false, keepPreviousData: true });
  const { isLiked, toggleLike } = useLibraryActions();
  const openMenu = useUI((s) => s.openTrackMenu);
  const isCurrent = usePlayer((s) => s.currentId === id);
  const playing = usePlayer((s) => s.playing && s.currentId === id);
  if (!catalog && isLoading) return <PageSkeleton />;
  if (!t) return <EmptyState title="Song not found" />;
  const artist = catalog!.artists.get(t.artists[0].id);
  const album = catalog!.albums.get(t.album.id);
  const color = t.cover?.color ?? "";
  const similar = (radio?.items ?? []).filter((r) => catalog!.byId.has(r.id));
  const ctx = { type: "track" as const, id: t.id, name: t.title, href: `/track/${t.id}` };
  const radioCtx = { type: "radio" as const, id: t.id, name: `${t.title} Radio`, href: `/track/${t.id}` };
  const play = () => {
    const st = usePlayer.getState();
    if (isCurrent) st.toggle();
    else st.playList([t.id, ...similar.map((s) => s.id)], 0, ctx, { shuffle: false });
  };
  const moreByArtist = artist ? artist.trackIds.filter((x) => x !== t.id).slice(0, 5) : [];
  const lyrics = full?.lyrics;

  return (
    <div>
      <CollectionTopBar title={t.title} color={color} ctx={ctx} ids={[t.id]} />
      <CollectionHeader
        color={color}
        kind="Song"
        title={t.title}
        description={t.subtitle}
        art={<Cover image={t.cover} size="lg" eager className="aspect-square w-full" />}
        meta={
          <>
            {artist && <Cover image={artistImage(artist)} className="mr-1 h-6 w-6" rounded="rounded-full" kind="artist" />}
            {t.artists.map((a, i) => (
              <span key={a.id}>
                {i > 0 && <span className="text-essential/70">, </span>}
                <Link href={`/artist/${a.id}`} className="font-semibold hover:underline">
                  {a.name}
                </Link>
              </span>
            ))}
            <span className="text-essential/70">·</span>
            <Link href={`/album/${t.album.id}`} className="text-essential/70 hover:underline">
              {t.album.title.length > 40 ? `${t.album.title.slice(0, 40)}…` : t.album.title}
            </Link>
            {t.year && <span className="meta text-essential/70">· {t.year}</span>}
            <span className="meta text-essential/70">· {formatDuration(t.durationMs)}</span>
          </>
        }
      />
      <div className="flex items-center gap-4 px-4 py-5 sm:px-6">
        <PlayButton playing={playing} onClick={play} label={playing ? "Pause" : `Play ${t.title}`} />
        <IconButton large label={isLiked(t.id) ? "Remove from Liked Songs" : "Save to Liked Songs"} dot={false} active={isLiked(t.id)} onClick={() => toggleLike(t.id)}>
          <HeartIcon filled={isLiked(t.id)} size={26} />
        </IconButton>
        <IconButton large label="Tune this radio" active={tuning || isTuned(tune)} onClick={() => setTuning(!tuning)}>
          <SlidersIcon size={24} />
        </IconButton>
        <IconButton large label="More options" onClick={() => openMenu(t.id, ctx)}>
          <MoreIcon size={28} />
        </IconButton>
      </div>

      {tuning && <TunePanel context={radioCtx} seeds={[t.id]} title="Tune this radio" className="mx-2 mb-4 sm:mx-4" />}

      <div className="grid grid-cols-1 items-start gap-4 px-2 sm:px-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Plate as="section" hue={glowHue(color)} glow={0.2} className="min-w-0 p-5">
          <h2 className="eyebrow mb-4 font-sans">Lyrics</h2>
          {lyrics && (lyrics.plain || lyrics.synced?.length) ? (
            <div className="max-h-[480px] overflow-hidden">
              <LyricsView trackId={t.id} lyrics={lyrics} compact />
            </div>
          ) : (
            <p className="text-sm text-subdued">{full ? "Lyrics aren't available for this song yet." : "Loading…"}</p>
          )}
        </Plate>
        <div className="min-w-0 space-y-4">
          {artist && (
            <Plate>
              <Link href={`/artist/${artist.id}`} className="ow-tap flex items-center gap-4 rounded-[inherit] p-4">
                <Cover image={artistImage(artist)} className="h-16 w-16 shrink-0" rounded="rounded-full" kind="artist" />
                <span className="block min-w-0">
                  <span className="eyebrow block">Artist</span>
                  <span className="block truncate font-display text-lg font-semibold">{artist.name}</span>
                </span>
              </Link>
            </Plate>
          )}
          {t.features && (
            <Plate className="p-5">
              <h2 className="eyebrow mb-4 font-sans">Audio analysis</h2>
              <AudioFeatureBars f={t.features} />
            </Plate>
          )}
        </div>
      </div>

      {similar.length > 0 && (
        <section className="mt-8 px-2 sm:px-4">
          <h2 className="px-2 pb-1 text-[22px] font-semibold tracking-tight sm:text-2xl">Recommended</h2>
          <p className="px-2 pb-3 text-[13px] text-subdued">Based on what&apos;s in this song</p>
          {similar.map((r) => (
            <TrackRow
              key={r.id}
              track={catalog!.byId.get(r.id)!}
              reason={r.reason}
              context={radioCtx}
              onPlay={() => usePlayer.getState().playList([t.id, ...similar.map((s) => s.id)], r.id, radioCtx, { shuffle: false })}
            />
          ))}
        </section>
      )}

      {moreByArtist.length > 0 && artist && (
        <section className="mt-8 px-2 sm:px-4">
          <h2 className="px-2 pb-3 text-[22px] font-semibold tracking-tight sm:text-2xl">More by {artist.name}</h2>
          {moreByArtist.map((tid) => (
            <TrackRow
              key={tid}
              track={catalog!.byId.get(tid)!}
              context={{ type: "artist", id: artist.id, name: artist.name, href: `/artist/${artist.id}` }}
              onPlay={() => usePlayer.getState().playList(artist.trackIds, tid, { type: "artist", id: artist.id, name: artist.name, href: `/artist/${artist.id}` })}
            />
          ))}
        </section>
      )}

      {album && (
        <Section title="From the album">
          <AlbumCard album={album} />
        </Section>
      )}
    </div>
  );
}

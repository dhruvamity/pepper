"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import useSWR from "swr";
import { Button } from "@/components/kit/button";
import { mix } from "@/components/kit/color";
import { Plate } from "@/components/kit/plate";
import { CollectionTopBar, EmptyState, PageSkeleton } from "@/components/ui/collection";
import { Section } from "@/components/ui/cards";
import { Cover } from "@/components/ui/cover";
import { AlbumCard, ArtistCard } from "@/components/ui/media";
import { PlayButton } from "@/components/ui/play-button";
import { TrackRow } from "@/components/ui/track-row";
import { fetcher } from "@/lib/client/api";
import { artistImage, useCatalog, usePopularity } from "@/lib/client/catalog";
import { useLibraryActions } from "@/lib/client/me";
import { useCollectionPlayback } from "@/lib/client/player/hooks";
import { usePlayer } from "@/lib/client/player/store";
import { formatCount, glowHue } from "@/lib/util";

export default function ArtistPage() {
  const { id } = useParams<{ id: string }>();
  const { catalog, isLoading } = useCatalog();
  const { data } = useSWR<{ popular: string[]; monthlyPlays: number; related: string[] }>(`/api/artists/${id}`, fetcher);
  const { data: pop } = usePopularity();
  const { isFollowing, toggleFollow } = useLibraryActions();
  const [showAll, setShowAll] = useState(false);
  const artist = catalog?.artists.get(id);
  const popular = (data?.popular ?? artist?.trackIds ?? []).filter((t) => catalog?.byId.has(t));
  const ctx = { type: "artist" as const, id, name: artist?.name, href: `/artist/${id}` };
  const all = artist ? [...new Set([...popular, ...artist.trackIds])] : [];
  const pb = useCollectionPlayback(ctx, all);
  if (!catalog && isLoading) return <PageSkeleton />;
  if (!artist) return <EmptyState title="Artist not found" />;
  const img = artistImage(artist);
  const color = img?.color ?? "";
  const hue = glowHue(color);
  const albums = artist.albumIds.map((a) => catalog!.albums.get(a)!).filter(Boolean);
  const appears = artist.appearsOn.map((a) => catalog!.albums.get(a)!).filter(Boolean);
  const related = (data?.related ?? []).map((a) => catalog!.artists.get(a)).filter(Boolean);
  const following = isFollowing(id);

  return (
    <div>
      <CollectionTopBar title={artist.name} color={color} ctx={ctx} ids={all} />
      {/* Full-bleed photo under a dark scrim, with white type whatever the picture is. */}
      <div className="relative -mt-14 h-[min(52vh,430px)] min-h-[300px] overflow-hidden sm:-mt-16 sm:rounded-t-card">
        {artist.image ? (
          <Cover image={artist.image} size="lg" eager className="absolute! inset-0 h-full w-full" rounded="" kind="artist" />
        ) : (
          <div className="absolute inset-0" style={{ backgroundImage: `linear-gradient(180deg, ${mix(hue, 70, "var(--color-surface)")}, var(--color-surface))` }}>
            <Cover image={img} size="lg" eager className="absolute! right-6 top-20 hidden h-56 w-56 shadow-cover sm:block" rounded="rounded-full" kind="artist" />
          </div>
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-black/20 to-black/85" />
        <div className="absolute inset-x-0 bottom-0 flex flex-wrap items-end justify-between gap-x-8 gap-y-3 px-4 pb-5 sm:px-6 sm:pb-6">
          <h1 className="text-balance min-w-0 text-5xl font-semibold leading-none tracking-tight text-white drop-shadow-lg sm:text-7xl lg:text-8xl">{artist.name}</h1>
          <p className="flex items-baseline gap-2 text-white">
            <span className="num text-4xl sm:text-5xl">{formatCount(data ? data.monthlyPlays : artist.trackIds.length)}</span>
            <span className="text-[13px] text-white/85">{data ? `${data.monthlyPlays === 1 ? "play" : "plays"} this month` : `${artist.trackIds.length === 1 ? "song" : "songs"}`}</span>
          </p>
        </div>
      </div>
      <div style={{ backgroundImage: `linear-gradient(180deg, ${mix(hue, 14)} 0%, transparent 240px)` }}>
        <div className="flex items-center gap-4 px-4 py-5 sm:px-6">
          <PlayButton playing={pb.isPlaying} onClick={pb.toggle} label={pb.isPlaying ? "Pause" : `Play ${artist.name}`} />
          <Button variant={following ? "neutral" : "ghost"} aria-pressed={following} onClick={() => toggleFollow(id)}>
            {following ? "Following" : "Follow"}
          </Button>
        </div>

        <section className="px-2 sm:px-4">
          <h2 className="px-2 pb-3 text-[22px] font-semibold tracking-tight sm:text-2xl">Popular</h2>
          {(showAll ? popular : popular.slice(0, 5)).map((tid, i) => {
            const t = catalog!.byId.get(tid)!;
            return (
              <TrackRow
                key={tid}
                track={t}
                index={i}
                showIndex
                showAlbum={false}
                meta={pop?.[tid]?.plays ? `${formatCount(pop[tid].plays)} plays` : undefined}
                context={ctx}
                onPlay={() => {
                  const st = usePlayer.getState();
                  if (st.currentId === tid) st.toggle();
                  else st.playList(all, tid, ctx);
                }}
              />
            );
          })}
          {popular.length > 5 && (
            <Button size="sm" onClick={() => setShowAll(!showAll)} className="mx-2 mt-2">
              {showAll ? "Show less" : "See more"}
            </Button>
          )}
        </section>

        {albums.length > 0 && (
          <Section title="Discography">
            {albums.map((a) => (
              <AlbumCard key={a.id} album={a} />
            ))}
          </Section>
        )}
        {appears.length > 0 && (
          <Section title="Appears on">
            {appears.map((a) => (
              <AlbumCard key={a.id} album={a} />
            ))}
          </Section>
        )}
        {related.length > 0 && (
          <Section title="Fans also like">
            {related.map((a) => (
              <ArtistCard key={a!.id} artist={a!} />
            ))}
          </Section>
        )}
        {artist.bio && (
          <section className="mt-8 px-2 sm:px-4">
            <Plate className="p-5">
              <h2 className="eyebrow mb-3 font-sans">About</h2>
              <p className="max-w-3xl whitespace-pre-line text-sm leading-relaxed text-subdued">{artist.bio}</p>
            </Plate>
          </section>
        )}
      </div>
    </div>
  );
}

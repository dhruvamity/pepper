"use client";

import { useParams } from "next/navigation";
import { Section } from "@/components/ui/cards";
import { ActionBar, CollectionHeader, CollectionTopBar, EmptyState, PageSkeleton, TrackTable } from "@/components/ui/collection";
import { Collage } from "@/components/ui/cover";
import { AlbumCard, ArtistCard } from "@/components/ui/media";
import { useCatalog, usePopularity } from "@/lib/client/catalog";
import type { CatalogTrack } from "@/lib/types";
import { uniqueBy } from "@/lib/util";

export default function GenrePage() {
  const { id } = useParams<{ id: string }>();
  const { catalog, isLoading } = useCatalog();
  const { data: pop } = usePopularity();
  if (!catalog) return isLoading ? <PageSkeleton /> : null;
  let name = "";
  // Genres keep their taxonomy colour; the two lists take the colour of their first cover.
  let color = "";
  let tracks: CatalogTrack[] = [];
  const byPop = (a: CatalogTrack, b: CatalogTrack) => (pop?.[b.id]?.pop ?? 0) - (pop?.[a.id]?.pop ?? 0) || b.createdAt - a.createdAt;
  if (id === "new") {
    name = "Recently added";
    tracks = catalog.tracks.slice(0, 50);
    color = tracks[0]?.cover?.color ?? "";
  } else if (id === "charts") {
    name = "Top 50";
    tracks = [...catalog.tracks].filter((t) => (pop?.[t.id]?.plays ?? 0) > 0).sort(byPop).slice(0, 50);
    color = tracks[0]?.cover?.color ?? "";
  } else {
    const g = catalog.genres.find((x) => x.key === id);
    if (!g) return <EmptyState title="Genre not found" />;
    name = g.name;
    color = g.color;
    tracks = g.trackIds.map((t) => catalog.byId.get(t)!).sort(byPop);
  }
  const ctx = { type: "genre" as const, id, name, href: `/genre/${id}` };
  const ids = tracks.map((t) => t.id);
  const artists = uniqueBy(tracks.flatMap((t) => t.artists), (a) => a.id)
    .map((a) => catalog.artists.get(a.id))
    .filter(Boolean)
    .slice(0, 12);
  const albums = uniqueBy(tracks, (t) => t.album.id)
    .map((t) => catalog.albums.get(t.album.id))
    .filter(Boolean)
    .slice(0, 12);
  return (
    <div>
      <CollectionTopBar title={name} color={color} ctx={ctx} ids={ids} />
      <CollectionHeader
        color={color}
        kind={id === "new" || id === "charts" ? "Chart" : "Genre"}
        title={name}
        art={<Collage images={tracks.slice(0, 4).map((t) => t.cover)} className="aspect-square w-full" />}
        meta={<span className="meta text-essential/70">{tracks.length} song{tracks.length === 1 ? "" : "s"}</span>}
      />
      {tracks.length ? (
        <>
          <ActionBar ctx={ctx} ids={ids} />
          <TrackTable tracks={tracks} ctx={ctx} />
          {artists.length > 1 && (
            <Section title="Artists">
              {artists.map((a) => (
                <ArtistCard key={a!.id} artist={a!} />
              ))}
            </Section>
          )}
          {albums.length > 1 && (
            <Section title="Albums">
              {albums.map((a) => (
                <AlbumCard key={a!.id} album={a!} />
              ))}
            </Section>
          )}
        </>
      ) : (
        <EmptyState title="Nothing here yet" body="Play some music and the charts will fill up." />
      )}
    </div>
  );
}

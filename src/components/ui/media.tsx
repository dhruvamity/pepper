"use client";

import Link from "next/link";
import { artistImage, useCatalog, type AlbumView, type ArtistView } from "@/lib/client/catalog";
import { useCollectionPlayback } from "@/lib/client/player/hooks";
import { usePlayer, type PlayContext } from "@/lib/client/player/store";
import type { CatalogTrack, MixSummary, Playlist } from "@/lib/types";
import { glowHue } from "@/lib/util";
import { mix as tint } from "../kit/color";
import { cx } from "../kit/cx";
import { Cover } from "./cover";
import { MediaCard, TILE, TilePlay, TileText } from "./cards";
import { LikedTile } from "./liked-tile";

export function AlbumCard({ album }: { album: AlbumView }) {
  const ctx: PlayContext = { type: "album", id: album.id, name: album.title, href: `/album/${album.id}` };
  const pb = useCollectionPlayback(ctx, album.trackIds);
  return (
    <MediaCard
      href={`/album/${album.id}`}
      title={album.title}
      subtitle={`${album.year ?? ""}${album.year ? " • " : ""}${album.artist.name}`}
      image={album.cover}
      playing={pb.isPlaying}
      onPlay={pb.toggle}
    />
  );
}

export function ArtistCard({ artist }: { artist: ArtistView }) {
  const ctx: PlayContext = { type: "artist", id: artist.id, name: artist.name, href: `/artist/${artist.id}` };
  const pb = useCollectionPlayback(ctx, artist.trackIds);
  return <MediaCard href={`/artist/${artist.id}`} title={artist.name} subtitle="Artist" image={artistImage(artist)} round playing={pb.isPlaying} onPlay={pb.toggle} />;
}

export function PlaylistCard({ playlist }: { playlist: Playlist }) {
  const { catalog } = useCatalog();
  const ctx: PlayContext = { type: "playlist", id: playlist.id, name: playlist.name, href: `/playlist/${playlist.id}` };
  const pb = useCollectionPlayback(ctx, playlist.trackIds);
  const covers = playlist.trackIds.slice(0, 4).map((id) => catalog?.byId.get(id)?.cover);
  return (
    <MediaCard
      href={`/playlist/${playlist.id}`}
      title={playlist.name}
      subtitle={playlist.shared ? `${playlist.trackIds.length} songs` : `By ${playlist.ownerName}${playlist.visibility === "public" ? " · Public" : ""}`}
      image={playlist.cover}
      images={playlist.cover ? undefined : covers}
      playing={pb.isPlaying}
      onPlay={playlist.trackIds.length ? pb.toggle : undefined}
    />
  );
}

/** Daily-mix artwork: the cover with a band of the mix's colour and its name. */
export function MixArt({ mix, className = "" }: { mix: Pick<MixSummary, "title" | "color" | "coverTrackIds">; className?: string }) {
  const { catalog } = useCatalog();
  const cover = catalog?.byId.get(mix.coverTrackIds[0])?.cover;
  const hue = glowHue(mix.color);
  return (
    <div className={cx("relative block aspect-square overflow-hidden rounded-cover", className)} style={{ backgroundColor: hue }}>
      <Cover image={cover} size="lg" className="absolute inset-0 h-full w-full" rounded="" />
      <span aria-hidden className="absolute inset-0" style={{ backgroundImage: `linear-gradient(180deg, transparent 35%, ${tint(hue, 55, "black")} 100%)` }} />
      <span aria-hidden className="absolute inset-x-0 bottom-0 h-1" style={{ backgroundColor: hue }} />
      <span className="absolute bottom-3 left-3 right-3 font-display text-[clamp(15px,4.5vw,22px)] font-semibold leading-tight text-white drop-shadow sm:text-xl">{mix.title}</span>
    </div>
  );
}

export function MixCard({ mix }: { mix: MixSummary }) {
  const ctx: PlayContext = { type: "mix", id: mix.id, name: mix.title, href: `/mix/${mix.id}` };
  const pb = useCollectionPlayback(ctx, mix.trackIds);
  return (
    <div className={TILE}>
      <Link href={`/mix/${mix.id}`} className="block rounded-[inherit]">
        {/* A wash of the mix's colour behind its artwork. */}
        <span className="block sm:p-2" style={{ backgroundImage: `radial-gradient(120% 90% at 50% 100%, ${tint(glowHue(mix.color), 45)}, transparent 75%)` }}>
          <MixArt mix={mix} className="w-full sm:rounded-control" />
        </span>
        <span className="line-clamp-2 block pt-2 font-mono text-[11px] leading-relaxed text-subdued sm:min-h-[46px] sm:px-3 sm:pb-3 sm:pt-0.5">{mix.description}</span>
      </Link>
      <TilePlay playing={pb.isPlaying} onPlay={pb.toggle} />
    </div>
  );
}

/** Track card for shelves: tapping it plays the shelf from that song. */
export function TrackCard({ track, list, index, ctx, reason, compact }: { track: CatalogTrack; list: string[]; index: number; ctx: PlayContext; reason?: string; compact?: boolean }) {
  const isCurrent = usePlayer((s) => s.currentId === track.id);
  const playing = usePlayer((s) => s.playing && s.currentId === track.id);
  const pb = useCollectionPlayback(ctx, list);
  const play = () => pb.playAt(list[index] ?? track.id);
  const artists = track.artists.map((a) => a.name).join(", ");
  if (compact) {
    return (
      <button type="button" onClick={play} className="ow-tap flex w-48 shrink-0 items-center gap-2.5 rounded-control bg-card p-2 pr-3 text-left shadow-rim">
        <Cover image={track.cover} className="h-11 w-11 shrink-0" />
        <span className="min-w-0">
          <span className={cx("block truncate text-sm font-semibold", isCurrent ? "text-accent" : "text-essential")}>{track.title}</span>
          <span className="block truncate text-xs text-subdued">{artists}</span>
        </span>
      </button>
    );
  }
  return (
    <div className={TILE}>
      <button type="button" data-ow-hover="off" onClick={play} className="block w-full rounded-[inherit] text-left">
        <Cover image={track.cover} className="aspect-square w-full rounded-cover sm:rounded-none" rounded="" />
        <TileText title={track.title} meta={reason ?? artists} active={isCurrent} />
      </button>
      <TilePlay playing={playing} onPlay={play} />
    </div>
  );
}

export function LikedArt({ className = "" }: { className?: string }) {
  return <LikedTile className={cx("aspect-square rounded-cover", className)} />;
}

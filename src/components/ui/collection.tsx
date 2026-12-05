"use client";

import { useCatalog } from "@/lib/client/catalog";
import { useCollectionPlayback } from "@/lib/client/player/hooks";
import { usePlayer, type PlayContext } from "@/lib/client/player/store";
import type { CatalogTrack } from "@/lib/types";
import { glowHue } from "@/lib/util";
import { ClockIcon, ShuffleIcon } from "../icons";
import { Plate } from "../kit/plate";
import { TopBar } from "../nav/top-bar";
import { IconButton, PlayButton } from "./play-button";
import { TrackRow } from "./track-row";

/** Hero plate for album, playlist and mix pages, glowing in the cover's colour. */
export function CollectionHeader({
  color,
  art,
  kind,
  title,
  description,
  meta,
}: {
  color: string;
  art: React.ReactNode;
  kind: string;
  title: string;
  description?: React.ReactNode;
  meta?: React.ReactNode;
}) {
  const size = title.length > 40 ? "text-2xl sm:text-3xl lg:text-4xl" : title.length > 20 ? "text-3xl sm:text-4xl lg:text-5xl" : "text-4xl sm:text-5xl lg:text-6xl";
  return (
    <div className="px-2 sm:px-4">
      <Plate hue={glowHue(color)} glow={0.55} grain className="flex flex-col items-center gap-5 p-5 sm:flex-row sm:items-end sm:gap-6 sm:p-6">
        <div className="w-[min(58vw,232px)] shrink-0 rounded-cover shadow-float sm:w-[176px] lg:w-[216px]">{art}</div>
        <div className="flex w-full min-w-0 flex-col gap-2 sm:gap-2.5">
          <span className="eyebrow text-essential/75!">{kind}</span>
          <h1 className={`text-balance font-semibold leading-[1.08] tracking-tight text-essential ${size}`}>{title}</h1>
          {description && <div className="line-clamp-2 text-sm text-essential/70">{description}</div>}
          {meta && <div className="flex flex-wrap items-center gap-x-1 text-[13px] text-essential/90">{meta}</div>}
        </div>
      </Plate>
    </div>
  );
}

export function ActionBar({
  ctx,
  ids,
  extra,
}: {
  ctx: PlayContext;
  ids: string[];
  extra?: React.ReactNode;
}) {
  const pb = useCollectionPlayback(ctx, ids);
  const shuffle = usePlayer((s) => s.shuffle);
  return (
    <div className="flex items-center gap-3 px-4 py-4 sm:gap-4 sm:px-6 sm:py-5">
      <PlayButton playing={pb.isPlaying} onClick={pb.toggle} label={pb.isPlaying ? "Pause" : `Play ${ctx.name ?? ""}`} />
      <IconButton large label={shuffle ? "Disable shuffle" : "Enable shuffle"} active={shuffle} onClick={() => usePlayer.getState().setShuffle(!shuffle)}>
        <ShuffleIcon size={26} />
      </IconButton>
      {extra}
    </div>
  );
}

/** Track table: header row on desktop, compact rows on phones. */
export function TrackTable({
  tracks,
  ctx,
  showAlbum = true,
  showCover = true,
  showIndex = true,
  reasons,
  meta,
  playlistId,
}: {
  tracks: CatalogTrack[];
  ctx: PlayContext;
  showAlbum?: boolean;
  showCover?: boolean;
  showIndex?: boolean;
  reasons?: Record<string, string>;
  meta?: (t: CatalogTrack) => string | undefined;
  playlistId?: string;
}) {
  const ids = tracks.map((t) => t.id);
  const pb = useCollectionPlayback(ctx, ids);
  return (
    <div className="px-2 sm:px-4">
      <div
        className="eyebrow sticky top-14 z-20 hidden h-9 items-center gap-4 border-b border-line bg-surface px-4 sm:top-16 md:grid"
        style={{ gridTemplateColumns: showAlbum ? (showIndex ? "16px 6fr 4fr minmax(120px,1fr)" : "6fr 4fr minmax(120px,1fr)") : showIndex ? "16px 1fr minmax(120px,auto)" : "1fr minmax(120px,auto)" }}
      >
        {showIndex && <span>#</span>}
        <span>Title</span>
        {showAlbum && <span>Album</span>}
        <span className="flex justify-end pr-11">
          <ClockIcon size={15} />
          <span className="sr-only">Duration</span>
        </span>
      </div>
      <div className="mt-1.5 flex flex-col">
        {tracks.map((t, i) => (
          <TrackRow
            key={`${t.id}-${i}`}
            track={t}
            index={i}
            showIndex={showIndex}
            showAlbum={showAlbum}
            showCover={showCover}
            reason={reasons?.[t.id]}
            meta={meta?.(t)}
            context={ctx}
            playlistId={playlistId}
            onPlay={() => pb.playAt(t.id)}
          />
        ))}
      </div>
    </div>
  );
}

export function useTracks(ids: string[] | undefined): CatalogTrack[] {
  const { catalog } = useCatalog();
  if (!catalog || !ids) return [];
  return ids.map((id) => catalog.byId.get(id)).filter(Boolean) as CatalogTrack[];
}

export function CollectionTopBar({ title, color, ctx, ids }: { title: string; color: string; ctx: PlayContext; ids: string[] }) {
  const pb = useCollectionPlayback(ctx, ids);
  return <TopBar title={title} color={glowHue(color)} onPlay={pb.toggle} playing={pb.isPlaying} fadeStart={120} fadeEnd={240} />;
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      <h2 className="text-2xl font-semibold">{title}</h2>
      {body && <p className="mt-2 max-w-sm text-subdued">{body}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div className="animate-pulse px-2 pt-14 sm:px-4 sm:pt-16">
      <div className="flex flex-col items-center gap-5 rounded-card bg-card p-5 shadow-rim sm:flex-row sm:items-end sm:p-6">
        <div className="h-[200px] w-[200px] rounded-cover bg-well" />
        <div className="w-full space-y-3">
          <div className="h-3 w-20 rounded-full bg-well" />
          <div className="h-11 w-2/3 rounded-control bg-well" />
          <div className="h-3 w-1/3 rounded-full bg-well" />
        </div>
      </div>
      <div className="mt-8 space-y-2 px-2">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-12 rounded-control bg-well" />
        ))}
      </div>
    </div>
  );
}

"use client";

import Link from "next/link";
import { memo } from "react";
import { useLibraryActions } from "@/lib/client/me";
import { usePlayer, type PlayContext } from "@/lib/client/player/store";
import { useUI } from "@/lib/client/ui";
import type { CatalogTrack } from "@/lib/types";
import { formatDuration } from "@/lib/util";
import { Equalizer, ExplicitBadge, HeartIcon, MoreIcon, PauseIcon, PlayIcon } from "../icons";
import { cx } from "../kit/cx";
import { Cover } from "./cover";

export function ArtistLinks({ artists, className = "" }: { artists: CatalogTrack["artists"]; className?: string }) {
  return (
    <span className={className}>
      {artists.map((a, i) => (
        <span key={a.id}>
          {i > 0 && ", "}
          <Link href={`/artist/${a.id}`} onClick={(e) => e.stopPropagation()} className="hover:text-essential hover:underline">
            {a.name}
          </Link>
        </span>
      ))}
    </span>
  );
}

interface Props {
  track: CatalogTrack;
  index?: number;
  showCover?: boolean;
  showAlbum?: boolean;
  showIndex?: boolean;
  reason?: string;
  meta?: string;
  context?: PlayContext;
  playlistId?: string;
  onPlay: () => void;
}

/**
 * A song in a list. The title is the button that plays it; like, more and the links are its
 * siblings. Clicking anywhere else on the row plays too, as a convenience for pointers.
 */
export const TrackRow = memo(function TrackRow({ track, index, showCover = true, showAlbum = true, showIndex = false, reason, meta, context, playlistId, onPlay }: Props) {
  const isCurrent = usePlayer((s) => s.currentId === track.id);
  const playing = usePlayer((s) => s.playing && s.currentId === track.id);
  const { isLiked, toggleLike } = useLibraryActions();
  const openMenu = useUI((s) => s.openTrackMenu);
  const liked = isLiked(track.id);
  const stop = (action: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    action();
  };

  return (
    <div
      onClick={onPlay}
      onContextMenu={(e) => {
        e.preventDefault();
        openMenu(track.id, context, playlistId);
      }}
      className="group grid cursor-pointer select-none grid-cols-[1fr_auto] items-center gap-3 rounded-control px-2 py-1.5 transition-colors focus-within:bg-well hover:bg-well active:bg-sel md:grid-cols-[var(--track-cols)] md:gap-4 md:px-4"
      style={{ "--track-cols": showAlbum ? (showIndex ? "16px 6fr 4fr minmax(120px,1fr)" : "6fr 4fr minmax(120px,1fr)") : showIndex ? "16px 1fr minmax(120px,auto)" : "1fr minmax(120px,auto)" } as React.CSSProperties}
    >
      {showIndex && (
        <div aria-hidden={!isCurrent || undefined} className="hidden w-4 justify-center font-mono text-[13px] tabular-nums text-subdued md:flex">
          <span className="group-hover:hidden">{isCurrent ? <Equalizer playing={playing} /> : (index ?? 0) + 1}</span>
          <span aria-hidden className="hidden text-essential group-hover:inline">
            {playing ? <PauseIcon size={14} /> : <PlayIcon size={14} />}
          </span>
        </div>
      )}
      <div className="flex min-w-0 items-center gap-3">
        {showCover && <Cover image={track.cover} className="h-12 w-12 shrink-0 md:h-10 md:w-10" alt="" />}
        <div className="min-w-0 flex-1">
          <button type="button" data-nav-target onClick={stop(onPlay)} className={cx("block w-full truncate rounded-sm text-left text-[15px] leading-tight", isCurrent ? "text-accent" : "text-essential")}>
            {track.title}
            {track.subtitle && <span className="ml-1.5 text-[13px] text-subdued">{track.subtitle}</span>}
          </button>
          <div className="mt-0.5 flex min-w-0 items-center text-[13px] text-subdued">
            {isCurrent && !showIndex && <Equalizer playing={playing} className="mr-1.5 md:hidden" />}
            {track.explicit && <ExplicitBadge />}
            <span className="truncate">
              {reason ? (
                <>
                  <ArtistLinks artists={track.artists} /> <span>· {reason}</span>
                </>
              ) : meta ? (
                meta
              ) : (
                <ArtistLinks artists={track.artists} />
              )}
            </span>
          </div>
        </div>
      </div>
      {showAlbum && (
        <div className="hidden min-w-0 md:block">
          <Link href={`/album/${track.album.id}`} onClick={(e) => e.stopPropagation()} className="block w-fit max-w-full truncate text-[13px] text-subdued hover:text-essential hover:underline">
            {track.album.title}
          </Link>
        </div>
      )}
      <div className="flex items-center justify-end gap-1 md:gap-2">
        <button
          type="button"
          aria-label={liked ? "Remove from Liked Songs" : "Save to Liked Songs"}
          onClick={stop(() => toggleLike(track.id))}
          className={cx("ow-tap hidden h-8 w-8 items-center justify-center rounded-full md:inline-flex", liked ? "text-accent" : "text-subdued opacity-0 hover:text-essential focus-visible:opacity-100 group-hover:opacity-100")}
        >
          <HeartIcon filled={liked} size={16} />
        </button>
        <span className="hidden w-12 text-right font-mono text-xs tabular-nums text-subdued md:block">{formatDuration(track.durationMs)}</span>
        <button
          type="button"
          aria-label={`More options for ${track.title}`}
          onClick={stop(() => openMenu(track.id, context, playlistId))}
          className="ow-tap inline-flex h-10 w-8 items-center justify-center rounded-full text-subdued hover:text-essential md:h-8 md:opacity-0 md:focus-visible:opacity-100 md:group-hover:opacity-100"
        >
          <MoreIcon size={20} />
        </button>
      </div>
    </div>
  );
});

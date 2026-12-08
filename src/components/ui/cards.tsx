"use client";

import Link from "next/link";
import { Children } from "react";
import type { ImageSet } from "@/lib/types";
import { cx } from "../kit/cx";
import { Collage, Cover } from "./cover";
import { PlayButton } from "./play-button";

/** The tile every shelf uses: a plate on larger screens, just the artwork on phones. */
export const TILE = "ow-tap group relative flex w-[150px] shrink-0 flex-col rounded-cover text-left sm:w-auto sm:overflow-hidden sm:rounded-card sm:bg-card sm:shadow-rim";

/** The Play button floating over a tile's artwork. It sits beside the tile's link, never inside it. */
export function TilePlay({ playing, onPlay, label }: { playing?: boolean; onPlay: () => void; label?: string }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-0 z-10 hidden aspect-square sm:block">
      <div className={cx("pointer-events-auto absolute bottom-2.5 right-2.5 transition-all duration-300", playing ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0 group-focus-within:translate-y-0 group-focus-within:opacity-100 group-hover:translate-y-0 group-hover:opacity-100")}>
        <PlayButton size="md" playing={playing} onClick={onPlay} label={label} />
      </div>
    </div>
  );
}

export function TileText({ title, meta, active, center }: { title: React.ReactNode; meta?: React.ReactNode; active?: boolean; center?: boolean }) {
  return (
    <span className={cx("block min-w-0 pt-2 sm:min-h-[66px] sm:px-3 sm:pb-3 sm:pt-2.5", center && "sm:text-center")}>
      <span className={cx("block truncate text-sm font-semibold leading-snug", active ? "text-accent" : "text-essential")}>{title}</span>
      {meta && <span className="mt-1 line-clamp-2 block font-mono text-[11px] leading-relaxed text-subdued">{meta}</span>}
    </span>
  );
}

/** Artwork edge to edge, a title and a mono meta line. */
export function MediaCard({
  href,
  title,
  subtitle,
  image,
  images,
  round,
  playing,
  onPlay,
  badge,
}: {
  href: string;
  title: string;
  subtitle?: React.ReactNode;
  image?: ImageSet;
  images?: (ImageSet | undefined)[];
  round?: boolean;
  playing?: boolean;
  onPlay?: () => void;
  badge?: React.ReactNode;
}) {
  const art = cx("aspect-square w-full", !round && "rounded-cover sm:rounded-none");
  return (
    <div className={TILE}>
      <Link href={href} data-nav-target className="block rounded-[inherit]">
        <span className={cx("relative block", round && "sm:px-3 sm:pt-3")}>
          {images ? <Collage images={images} className={art} rounded="" /> : <Cover image={image} kind={round ? "artist" : "track"} className={art} rounded={round ? "rounded-full" : ""} />}
          {badge}
        </span>
        <TileText title={title} meta={subtitle} active={playing} center={round} />
      </Link>
      {onPlay && <TilePlay playing={playing} onPlay={onPlay} />}
    </div>
  );
}

/** Section with an eyebrow, title and "Show all"; a horizontal scroller on phones, a grid on larger screens. */
export function Section({
  title,
  eyebrow,
  subtitle,
  href,
  children,
  grid = true,
  rail = false,
  limit,
  label = false,
}: {
  title: React.ReactNode;
  eyebrow?: string;
  subtitle?: string;
  href?: string;
  children: React.ReactNode;
  grid?: boolean;
  rail?: boolean;
  /** Show at most this many items; "Show all" or the page itself covers the rest. */
  limit?: number;
  /** Head the group with a quiet eyebrow label instead of a title, as search results do. */
  label?: boolean;
}) {
  const items = limit ? Children.toArray(children).slice(0, limit) : children;
  return (
    <section className={rail ? "mt-6" : "mt-7 sm:mt-9"}>
      <div className="mb-3 flex items-end justify-between gap-4 px-4 sm:mb-4 sm:px-6">
        <div className="min-w-0">
          {eyebrow && <p className="eyebrow mb-1">{eyebrow}</p>}
          <h2 className={label ? "eyebrow font-sans" : "truncate text-[22px] font-semibold leading-tight tracking-tight text-essential sm:text-2xl"}>
            {href ? (
              <Link href={href} className="hover:underline">
                {title}
              </Link>
            ) : (
              title
            )}
          </h2>
          {subtitle && <p className="mt-0.5 text-[13px] text-subdued">{subtitle}</p>}
        </div>
        {href && (
          <Link href={href} className="ow-tap shrink-0 rounded-full px-3 py-1 text-[13px] font-semibold text-subdued hover:text-essential">
            Show all
          </Link>
        )}
      </div>
      {rail ? (
        <div className="no-scrollbar flex gap-3 overflow-x-auto px-4 pb-1 sm:px-6 sm:[&>*]:w-[164px]">{items}</div>
      ) : grid ? (
        <div className="no-scrollbar flex gap-3 overflow-x-auto px-4 pb-1 sm:grid sm:grid-cols-[repeat(auto-fill,minmax(164px,1fr))] sm:gap-4 sm:overflow-visible sm:px-6">{items}</div>
      ) : (
        <div className="px-2">{items}</div>
      )}
    </section>
  );
}

"use client";

import Link from "next/link";
import { artistImage, useCatalog } from "@/lib/client/catalog";
import { useMe } from "@/lib/client/me";
import { useCollectionPlayback } from "@/lib/client/player/hooks";
import type { PlayContext } from "@/lib/client/player/store";
import type { ImageSet, MixSummary, Shortcut } from "@/lib/types";
import { cx } from "../kit/cx";
import { Collage, Cover } from "./cover";
import { LikedTile } from "./liked-tile";
import { PlayButton } from "./play-button";

interface Resolved {
  title: string;
  href: string;
  ids: string[];
  ctx: PlayContext;
  art: React.ReactNode;
}

const ART = "h-14 w-14 shrink-0";

function Tile({ item }: { item: Resolved }) {
  const pb = useCollectionPlayback(item.ctx, item.ids);
  return (
    <div className="group relative flex min-w-0 items-center overflow-hidden rounded-control bg-well shadow-[inset_0_0_0_1px_var(--color-hair)]">
      <Link href={item.href} className="ow-tap flex min-w-0 flex-1 items-center gap-2.5 rounded-[inherit]">
        {item.art}
        <span className={cx("line-clamp-2 min-w-0 pr-3 text-[13px] font-semibold leading-tight", pb.isPlaying && "text-accent", item.ids.length > 0 && "sm:group-hover:pr-12")}>{item.title}</span>
      </Link>
      {item.ids.length > 0 && (
        <span className={cx("absolute right-2 hidden transition-opacity sm:block", pb.isPlaying ? "opacity-100" : "opacity-0 group-focus-within:opacity-100 group-hover:opacity-100")}>
          <PlayButton size="sm" playing={pb.isPlaying} onClick={pb.toggle} label={pb.isPlaying ? "Pause" : `Play ${item.title}`} />
        </span>
      )}
    </div>
  );
}

/** Quick tiles into the places a listener returns to. */
export function ShortcutTiles({ shortcuts, mixes, className }: { shortcuts: Shortcut[]; mixes: MixSummary[]; className?: string }) {
  const { catalog } = useCatalog();
  const { data: me } = useMe();
  if (!catalog) return null;

  const resolve = (s: Shortcut): Resolved | null => {
    const cover = (image: ImageSet | undefined, kind: "track" | "artist" = "track") => <Cover image={image} kind={kind} className={ART} rounded="" />;
    const collage = (ids: string[]) => <Collage images={ids.slice(0, 4).map((id) => catalog.byId.get(id)?.cover)} className={ART} rounded="" />;
    if (s.type === "liked") {
      const ids = Object.entries(me?.library.likes ?? {})
        .sort((a, b) => b[1] - a[1])
        .map(([id]) => id)
        .filter((id) => catalog.byId.has(id));
      return { title: "Liked Songs", href: "/liked", ids, ctx: { type: "liked", id: "liked", name: "Liked Songs", href: "/liked" }, art: <LikedTile className={ART} /> };
    }
    if (s.type === "album") {
      const a = catalog.albums.get(s.id);
      return a ? { title: a.title, href: `/album/${a.id}`, ids: a.trackIds, ctx: { type: "album", id: a.id, name: a.title, href: `/album/${a.id}` }, art: cover(a.cover) } : null;
    }
    if (s.type === "artist") {
      const a = catalog.artists.get(s.id);
      return a ? { title: a.name, href: `/artist/${a.id}`, ids: a.trackIds, ctx: { type: "artist", id: a.id, name: a.name, href: `/artist/${a.id}` }, art: cover(artistImage(a), "artist") } : null;
    }
    if (s.type === "playlist") {
      const p = me?.playlists.find((x) => x.id === s.id) ?? catalog.playlists.get(s.id);
      return p ? { title: p.name, href: `/playlist/${p.id}`, ids: p.trackIds, ctx: { type: "playlist", id: p.id, name: p.name, href: `/playlist/${p.id}` }, art: collage(p.trackIds) } : null;
    }
    const m = mixes.find((x) => x.id === s.id);
    return m ? { title: m.title, href: `/mix/${m.id}`, ids: m.trackIds, ctx: { type: "mix", id: m.id, name: m.title, href: `/mix/${m.id}` }, art: cover(catalog.byId.get(m.coverTrackIds[0])?.cover) } : null;
  };

  const items = shortcuts.flatMap((s) => {
    const item = resolve(s);
    return item ? [{ key: `${s.type}:${s.id}`, item }] : [];
  });
  if (!items.length) return null;
  return (
    <div className={cx("grid grid-cols-2 gap-2 lg:grid-cols-4 [&>*:nth-child(n+7)]:hidden sm:[&>*:nth-child(n+7)]:flex", className)}>
      {items.map(({ key, item }) => (
        <Tile key={key} item={item} />
      ))}
    </div>
  );
}

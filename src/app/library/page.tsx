"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useSyncExternalStore } from "react";
import useSWR from "swr";
import { ChartIcon, Equalizer, GridIcon, ListIcon, PlusIcon } from "@/components/icons";
import { cx } from "@/components/kit/cx";
import { Plate } from "@/components/kit/plate";
import { Segmented } from "@/components/kit/segmented";
import { Avatar, TopBar } from "@/components/nav/top-bar";
import { Collage, Cover } from "@/components/ui/cover";
import { LikedTile } from "@/components/ui/liked-tile";
import { AlbumCard, ArtistCard, PlaylistCard } from "@/components/ui/media";
import { PlayButton } from "@/components/ui/play-button";
import { fetcher } from "@/lib/client/api";
import { artistImage, useCatalog } from "@/lib/client/catalog";
import { useMe, usePlaylistActions } from "@/lib/client/me";
import { useCollectionPlayback } from "@/lib/client/player/hooks";
import { usePlayer } from "@/lib/client/player/store";
import { useLocalSetting } from "@/lib/client/settings";
import { useUI } from "@/lib/client/ui";
import type { ImageSet, PlaySourceType, Playlist } from "@/lib/types";

type Filter = "all" | "playlists" | "artists" | "albums" | "recent";
type View = "list" | "grid";

const VIEW_KEY = "pepper.libraryView";
const WIDE = "(min-width: 640px)";
const viewListeners = new Set<() => void>();

/** List on phones and grid on larger screens, until the listener picks one; the pick is remembered. */
function useLibraryView(): [View, (view: View) => void] {
  const view = useSyncExternalStore(
    (notify) => {
      viewListeners.add(notify);
      const media = window.matchMedia(WIDE);
      media.addEventListener("change", notify);
      return () => {
        viewListeners.delete(notify);
        media.removeEventListener("change", notify);
      };
    },
    (): View => {
      const saved = localStorage.getItem(VIEW_KEY);
      return saved === "list" || saved === "grid" ? saved : window.matchMedia(WIDE).matches ? "grid" : "list";
    },
    (): View => "list",
  );
  return [
    view,
    (next) => {
      localStorage.setItem(VIEW_KEY, next);
      viewListeners.forEach((notify) => notify());
    },
  ];
}

interface Item {
  key: string;
  kind: "playlist" | "artist" | "album";
  id: string;
  title: string;
  subtitle: string;
  href: string;
  image?: ImageSet;
  images?: (ImageSet | undefined)[];
  at: number;
}
interface RecentPlay {
  trackId: string;
  at: number;
  source?: { type: PlaySourceType; id?: string };
}

function Row({ item }: { item: Item }) {
  const ctx = usePlayer((s) => s.context);
  const playing = usePlayer((s) => s.playing);
  const active = ctx?.id === item.id;
  return (
    <Link href={item.href} className="ow-tap flex items-center gap-3 rounded-control px-2 py-2">
      {item.images ? (
        <Collage images={item.images} className="h-14 w-14 shrink-0" />
      ) : (
        <Cover image={item.image} className="h-14 w-14 shrink-0" rounded={item.kind === "artist" ? "rounded-full" : "rounded-cover"} kind={item.kind === "artist" ? "artist" : "track"} />
      )}
      <div className="min-w-0 flex-1">
        <div className={cx("truncate text-[15px] font-medium", active ? "text-accent" : "text-essential")}>{item.title}</div>
        <div className="meta mt-0.5 truncate text-xs capitalize text-subdued">{item.subtitle}</div>
      </div>
      {active && <Equalizer playing={playing} className="mr-2" />}
    </Link>
  );
}

export default function LibraryPage() {
  const { createPlaylist } = usePlaylistActions();
  const { data: me } = useMe();
  const { catalog } = useCatalog();
  const router = useRouter();
  const openProfile = useUI((s) => s.setProfileOpen);
  const [filter, setFilter] = useLocalSetting<Filter>("pepper.libraryFilter", "all");
  const [sort, setSort] = useLocalSetting<"recent" | "alpha">("pepper.librarySort", "recent");
  const [view, setView] = useLibraryView();
  const { data: stats } = useSWR<{ recent: RecentPlay[] }>(filter === "recent" && me ? "/api/me/stats" : null, fetcher, { revalidateOnFocus: false });
  const likedIds = useMemo(
    () =>
      Object.entries(me?.library.likes ?? {})
        .sort((a, b) => b[1] - a[1])
        .map(([id]) => id)
        .filter((id) => catalog?.byId.has(id)),
    [me, catalog],
  );
  const likedPb = useCollectionPlayback({ type: "liked", name: "Liked Songs", href: "/liked" }, likedIds);

  const playlistById = useMemo(() => {
    const map = new Map<string, Playlist>();
    for (const p of catalog?.playlists.values() ?? []) map.set(p.id, p);
    for (const p of me?.savedPlaylists ?? []) map.set(p.id, p);
    for (const p of me?.playlists ?? []) map.set(p.id, p);
    return map;
  }, [catalog, me]);

  const items = useMemo(() => {
    if (!me || !catalog) return [];
    const playlistItem = (p: Playlist, at: number): Item => ({
      key: `p-${p.id}`,
      kind: "playlist",
      id: p.id,
      title: p.name,
      subtitle: p.shared ? `Playlist · ${p.trackIds.length} songs` : `Playlist · ${p.ownerName}`,
      href: `/playlist/${p.id}`,
      image: p.cover,
      images: p.cover ? undefined : p.trackIds.slice(0, 4).map((id) => catalog.byId.get(id)?.cover),
      at,
    });
    const artistItem = (id: string, at: number): Item | null => {
      const a = catalog.artists.get(id);
      return a ? { key: `a-${id}`, kind: "artist", id, title: a.name, subtitle: "Artist", href: `/artist/${id}`, image: artistImage(a), at } : null;
    };
    const albumItem = (id: string, at: number): Item | null => {
      const a = catalog.albums.get(id);
      return a ? { key: `l-${id}`, kind: "album", id, title: a.title, subtitle: `${a.kind} · ${a.artist.name}`, href: `/album/${id}`, image: a.cover, at } : null;
    };

    if (filter === "recent") {
      // Collections behind the latest plays, newest first, each listed once.
      const seen = new Set<string>();
      const out: Item[] = [];
      for (const play of stats?.recent ?? []) {
        const track = catalog.byId.get(play.trackId);
        const source = play.source;
        let item: Item | null = null;
        if (source?.type === "playlist" && source.id && playlistById.has(source.id)) item = playlistItem(playlistById.get(source.id)!, play.at);
        else if (source?.type === "artist" && source.id) item = artistItem(source.id, play.at);
        else if (track) item = albumItem(track.album.id, play.at);
        if (item && !seen.has(item.key)) {
          seen.add(item.key);
          out.push(item);
        }
      }
      return out;
    }

    const out: Item[] = [];
    for (const p of me.playlists) out.push(playlistItem(p, p.updatedAt));
    for (const [id, at] of Object.entries(me.library.playlists ?? {})) {
      const p = playlistById.get(id);
      if (p && !me.playlists.some((x) => x.id === id)) out.push(playlistItem(p, at));
    }
    for (const [id, at] of Object.entries(me.library.artists)) {
      const item = artistItem(id, at);
      if (item) out.push(item);
    }
    for (const [id, at] of Object.entries(me.library.albums)) {
      const item = albumItem(id, at);
      if (item) out.push(item);
    }
    return out
      .filter((i) => filter === "all" || `${i.kind}s` === filter)
      .sort((a, b) => (sort === "alpha" ? a.title.localeCompare(b.title) : b.at - a.at));
  }, [me, catalog, filter, sort, stats, playlistById]);

  const preview = likedIds
    .slice(0, 3)
    .map((id) => catalog?.byId.get(id))
    .filter(Boolean)
    .map((t) => `${t!.artists[0]?.name} ${t!.title}`)
    .join(" · ");

  const showLiked = filter === "all" || filter === "playlists";
  const likedCount = `${likedIds.length} liked song${likedIds.length === 1 ? "" : "s"}`;

  return (
    <div className="pb-4">
      <TopBar showBack={false}>
        <button type="button" onClick={() => openProfile(true)} className="rounded-full md:hidden" aria-label="Account">
          <Avatar size={32} />
        </button>
        <h1 className="truncate text-2xl font-semibold">Your Library</h1>
        <Link href="/stats" className="ow-tap ml-auto flex h-8 items-center gap-1.5 rounded-full bg-well px-3 text-[13px] font-semibold shadow-rim md:hidden">
          <ChartIcon size={16} />
          Stats
        </Link>
        <button
          type="button"
          aria-label="Create playlist"
          onClick={async () => {
            const p = await createPlaylist();
            router.push(`/playlist/${p.id}`);
          }}
          className="ow-tap flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-subdued md:hidden"
        >
          <PlusIcon size={22} />
        </button>
      </TopBar>

      <div className="px-4 sm:px-6">
        <Segmented
          size="sm"
          label="Show in your library"
          options={[
            { value: "all", label: "All" },
            { value: "playlists", label: "Playlists" },
            { value: "artists", label: "Artists" },
            { value: "albums", label: "Albums" },
            { value: "recent", label: "Recent" },
          ]}
          value={filter}
          onChange={setFilter}
        />
        <div className="mt-3 flex items-center justify-between gap-3">
          {filter === "recent" ? (
            <span className="meta text-xs text-subdued">Recently played</span>
          ) : (
            <button type="button" onClick={() => setSort(sort === "recent" ? "alpha" : "recent")} className="ow-tap meta -ml-2 rounded-full px-2 py-1 text-xs text-subdued">
              {sort === "recent" ? "Recents" : "Alphabetical"}
            </button>
          )}
          <Segmented
            size="sm"
            label="Layout"
            options={[
              { value: "list", label: <span className="sr-only">List</span>, icon: <ListIcon size={15} /> },
              { value: "grid", label: <span className="sr-only">Grid</span>, icon: <GridIcon size={15} /> },
            ]}
            value={view}
            onChange={setView}
          />
        </div>
      </div>

      {view === "list" ? (
        <div className="mt-2 px-2 sm:px-4">
          {showLiked && (
            <Link href="/liked" className="ow-tap flex items-center gap-3 rounded-control px-2 py-2">
              <LikedTile className="h-14 w-14 rounded-cover" />
              <div className="min-w-0">
                <div className="truncate text-[15px] font-medium">Liked Songs</div>
                <div className="meta mt-0.5 text-xs text-subdued">Pinned · {likedCount}</div>
              </div>
            </Link>
          )}
          {items.map((i) => (
            <Row key={i.key} item={i} />
          ))}
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3 px-4 sm:grid-cols-[repeat(auto-fill,minmax(172px,1fr))] sm:gap-4 sm:px-6 [&>*]:w-auto!">
          {showLiked && (
            <Plate hue="var(--color-accent)" glow={0.42} grain className="col-span-2 min-h-[220px]">
              <Link href="/liked" className="ow-tap flex h-full flex-col justify-between gap-5 rounded-[inherit] p-5">
                <LikedTile className="h-16 w-16 rounded-control" />
                <span className="block pr-14">
                  <span className="line-clamp-2 text-[13px] text-essential/75">{preview || "Songs you like will appear here"}</span>
                  <span className="mt-3 block font-display text-3xl font-semibold tracking-tight">Liked Songs</span>
                  <span className="meta mt-1 block text-xs text-essential/75">{likedCount}</span>
                </span>
              </Link>
              {likedIds.length > 0 && (
                <span className="absolute bottom-5 right-5">
                  <PlayButton size="md" playing={likedPb.isPlaying} onClick={likedPb.toggle} label={likedPb.isPlaying ? "Pause" : "Play Liked Songs"} />
                </span>
              )}
            </Plate>
          )}
          {items.map((i) => {
            if (i.kind === "playlist") {
              const p = playlistById.get(i.id);
              return p ? <PlaylistCard key={i.key} playlist={p} /> : null;
            }
            if (i.kind === "artist") return <ArtistCard key={i.key} artist={catalog!.artists.get(i.id)!} />;
            return <AlbumCard key={i.key} album={catalog!.albums.get(i.id)!} />;
          })}
        </div>
      )}

      {me && !items.length && filter !== "all" && (
        <p className="px-6 py-10 text-center text-sm text-subdued">{filter === "recent" ? (stats ? "Nothing played recently." : "Loading recent plays…") : "Nothing here yet — follow artists and save albums to see them in your library."}</p>
      )}
    </div>
  );
}

"use client";

import Link from "next/link";
import { useMemo, useState, type KeyboardEvent, type RefObject } from "react";
import { CloseIcon, SearchIcon } from "@/components/icons";
import { Button } from "@/components/kit/button";
import { mix } from "@/components/kit/color";
import { cx } from "@/components/kit/cx";
import { Plate } from "@/components/kit/plate";
import { Segmented } from "@/components/kit/segmented";
import { Section } from "@/components/ui/cards";
import { EmptyState } from "@/components/ui/collection";
import { Collage, Cover } from "@/components/ui/cover";
import { AlbumCard, ArtistCard, PlaylistCard } from "@/components/ui/media";
import { PlayButton } from "@/components/ui/play-button";
import { TrackRow } from "@/components/ui/track-row";
import { artistImage, useCatalog } from "@/lib/client/catalog";
import { useCollectionPlayback } from "@/lib/client/player/hooks";
import { usePlayer } from "@/lib/client/player/store";
import { glowHue } from "@/lib/util";

const RECENT_KEY = "pepper.recentSearches";

/** The last eight things looked for, kept in this browser. */
export function useRecentSearches() {
  const [recent, setRecent] = useState<string[]>(() => {
    if (typeof window === "undefined") return [];
    try {
      return JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    } catch {
      return [];
    }
  });
  return {
    recent,
    remember(query: string) {
      const term = query.trim();
      if (!term) return;
      const next = [term, ...recent.filter((r) => r.toLowerCase() !== term.toLowerCase())].slice(0, 8);
      setRecent(next);
      try {
        localStorage.setItem(RECENT_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
    },
    clear() {
      setRecent([]);
      localStorage.removeItem(RECENT_KEY);
    },
  };
}

/**
 * Arrow keys walk from the search field through everything marked data-nav-target, in reading
 * order, and back up into the field.
 */
export function useArrowNav(field: RefObject<HTMLInputElement | null>) {
  return (event: KeyboardEvent<HTMLElement>) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    const targets = [...event.currentTarget.querySelectorAll<HTMLElement>("[data-nav-target]")].filter((el) => el.getClientRects().length > 0);
    const at = targets.indexOf(document.activeElement as HTMLElement);
    const typing = document.activeElement === field.current;
    if (!typing && at === -1) return;
    const forward = event.key === "ArrowDown" || (!typing && event.key === "ArrowRight");
    const back = !typing && (event.key === "ArrowUp" || event.key === "ArrowLeft");
    if (forward && targets.length) {
      event.preventDefault();
      targets[typing ? 0 : Math.min(at + 1, targets.length - 1)].focus();
    } else if (back) {
      event.preventDefault();
      (at > 0 ? targets[at - 1] : field.current)?.focus();
    }
  };
}

export function SearchField({ value, onChange, onSubmit, inputRef, autoFocus, hint }: { value: string; onChange: (value: string) => void; onSubmit: () => void; inputRef: RefObject<HTMLInputElement | null>; autoFocus?: boolean; hint?: boolean }) {
  return (
    <form
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
      className="field flex h-12 max-w-[520px] items-center gap-2.5 rounded-full! pl-4 pr-2"
    >
      <SearchIcon size={20} className="shrink-0 text-subdued" />
      <input
        ref={inputRef}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onSubmit}
        autoFocus={autoFocus}
        placeholder="What do you want to listen to?"
        aria-label="Search songs, artists and albums"
        className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-essential outline-none placeholder:text-subdued focus-visible:outline-none"
        enterKeyHint="search"
        autoCorrect="off"
        autoCapitalize="none"
      />
      {value ? (
        <button
          type="button"
          onClick={() => {
            onChange("");
            inputRef.current?.focus();
          }}
          aria-label="Clear search"
          className="ow-tap grid h-8 w-8 shrink-0 place-items-center rounded-full text-subdued"
        >
          <CloseIcon size={16} />
        </button>
      ) : (
        hint && <kbd aria-hidden className="meta mr-2 hidden shrink-0 text-xs text-subdued md:block">⌘K</kbd>
      )}
    </form>
  );
}

export function RecentSearches({ recent, onPick, onClear }: { recent: string[]; onPick: (term: string) => void; onClear: () => void }) {
  if (!recent.length) return null;
  return (
    <div className="px-4 pt-6 sm:px-6">
      <div className="flex items-center justify-between gap-3">
        <h2 className="eyebrow font-sans">Recent searches</h2>
        <Button size="sm" onClick={onClear}>
          Clear
        </Button>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {recent.map((term) => (
          <button key={term} type="button" data-nav-target onClick={() => onPick(term)} className="ow-tap rounded-full bg-well px-4 py-2 text-sm font-semibold shadow-[inset_0_0_0_1px_var(--color-hair)]">
            {term}
          </button>
        ))}
      </div>
    </div>
  );
}

type Kind = "track" | "artist" | "album" | "playlist";

function TopResult({ type, id }: { type: Kind; id: string }) {
  const { catalog } = useCatalog();
  const track = type === "track" ? catalog?.byId.get(id) : undefined;
  const artist = type === "artist" ? catalog?.artists.get(id) : undefined;
  const album = type === "album" ? catalog?.albums.get(id) : undefined;
  const playlist = type === "playlist" ? catalog?.playlists.get(id) : undefined;
  const ids = track ? [track.id] : artist ? artist.trackIds : album ? album.trackIds : (playlist?.trackIds ?? []);
  const ctx = track
    ? { type: "search" as const, name: track.title }
    : artist
      ? { type: "artist" as const, id: artist.id, name: artist.name, href: `/artist/${artist.id}` }
      : playlist
        ? { type: "playlist" as const, id: playlist.id, name: playlist.name, href: `/playlist/${playlist.id}` }
        : { type: "album" as const, id: album?.id, name: album?.title, href: `/album/${album?.id}` };
  const pb = useCollectionPlayback(ctx, ids);
  const href = track ? `/track/${track.id}` : artist ? `/artist/${artist.id}` : playlist ? `/playlist/${playlist.id}` : `/album/${album?.id}`;
  const image = track?.cover ?? (artist ? artistImage(artist) : album?.cover);
  const title = track?.title ?? artist?.name ?? album?.title ?? playlist?.name ?? "";
  const label = track ? "Song" : artist ? "Artist" : playlist ? "Playlist" : "Album";
  const sub = track ? track.artists.map((a) => a.name).join(", ") : album ? album.artist.name : playlist ? `${playlist.trackIds.length} songs` : "";
  return (
    <Plate hue={glowHue(image?.color)} glow={0.34}>
      <Link href={href} data-nav-target className="ow-tap flex flex-col gap-4 rounded-[inherit] p-5">
        {playlist ? (
          <Collage images={playlist.trackIds.slice(0, 4).map((t) => catalog?.byId.get(t)?.cover)} className="h-24 w-24 shadow-cover" />
        ) : (
          <Cover image={image} className="h-24 w-24 shadow-cover" rounded={artist ? "rounded-full" : "rounded-cover"} kind={artist ? "artist" : "track"} />
        )}
        <span className="block min-w-0 pr-14">
          <span className="block truncate font-display text-3xl font-semibold tracking-tight">{title}</span>
          <span className="mt-1 block truncate text-sm text-subdued">
            {label}
            {sub && ` · ${sub}`}
          </span>
        </span>
      </Link>
      <span className="absolute bottom-5 right-5">
        <PlayButton size="md" playing={pb.isPlaying} onClick={pb.toggle} label={pb.isPlaying ? "Pause" : `Play ${title}`} />
      </span>
    </Plate>
  );
}

const FILTERS = ["all", "songs", "playlists", "artists", "albums"] as const;
type Filter = (typeof FILTERS)[number];

export function SearchResults({ query }: { query: string }) {
  const { catalog } = useCatalog();
  const [filter, setFilter] = useState<Filter>("all");
  const results = useMemo(() => (catalog && query.trim() ? catalog.search(query) : null), [catalog, query]);

  if (!results || (!results.tracks.length && !results.artists.length && !results.albums.length && !results.playlists.length)) {
    return <EmptyState title={`No results found for “${query}”`} body="Check the spelling, or try a different song, artist or album name." />;
  }
  const songs = results.tracks.map((id) => catalog!.byId.get(id)!).filter(Boolean);
  const playlists = results.playlists.map((id) => catalog!.playlists.get(id)!).filter(Boolean);
  const ctx = { type: "search" as const, name: `“${query}”`, href: `/search?q=${encodeURIComponent(query)}` };
  // A song picked from search plays on its own, then autoplay continues with songs like it
  // (not with the rest of the search results, which can be anything with a similar name).
  const playSong = (id: string, title: string) => usePlayer.getState().playList([id], 0, { type: "search", name: title });
  const shown = filter === "playlists" && !playlists.length ? "all" : filter;

  return (
    <div className="pb-6">
      <div className="px-4 pt-4 sm:px-6">
        <Segmented
          size="sm"
          label="Show results"
          options={FILTERS.filter((f) => f !== "playlists" || playlists.length > 0).map((f) => ({ value: f, label: f[0].toUpperCase() + f.slice(1) }))}
          value={shown}
          onChange={setFilter}
        />
      </div>

      {shown === "all" && (
        <div className="grid gap-6 px-4 pt-6 sm:px-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          {results.top && (
            <div className="min-w-0">
              <h2 className="eyebrow mb-3 font-sans">Top result</h2>
              <TopResult type={results.top.type} id={results.top.id} />
            </div>
          )}
          {songs.length > 0 && (
            <div className="min-w-0">
              <h2 className="eyebrow mb-2 font-sans">Songs</h2>
              <div className="-mx-2">
                {songs.slice(0, 4).map((t) => (
                  <TrackRow key={t.id} track={t} showAlbum={false} context={ctx} onPlay={() => playSong(t.id, t.title)} />
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {shown === "songs" && (
        <div className="px-2 pt-4 sm:px-4">
          {songs.map((t) => (
            <TrackRow key={t.id} track={t} context={ctx} onPlay={() => playSong(t.id, t.title)} />
          ))}
        </div>
      )}

      {(shown === "all" || shown === "playlists") && playlists.length > 0 && (
        <Section label title="Playlists">
          {playlists.map((p) => (
            <PlaylistCard key={p.id} playlist={p} />
          ))}
        </Section>
      )}
      {(shown === "all" || shown === "artists") && results.artists.length > 0 && (
        <Section label title="Artists">
          {results.artists.map((id) => {
            const a = catalog!.artists.get(id);
            return a ? <ArtistCard key={id} artist={a} /> : null;
          })}
        </Section>
      )}
      {(shown === "all" || shown === "albums") && results.albums.length > 0 && (
        <Section label title="Albums">
          {results.albums.map((id) => {
            const a = catalog!.albums.get(id);
            return a ? <AlbumCard key={id} album={a} /> : null;
          })}
        </Section>
      )}
      {shown === "all" && results.genres.length > 0 && (
        <div className="px-4 pt-8 sm:px-6">
          <h2 className="eyebrow mb-3 font-sans">Genres</h2>
          <div className="flex flex-wrap gap-2">
            {results.genres.map((g) => {
              const genre = catalog!.genres.find((x) => x.key === g);
              return genre ? <GenreChip key={g} name={genre.name} href={`/genre/${g}`} color={genre.color} /> : null;
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/** Colour marks the genre; the text stays on a dark mix of it. */
function GenreChip({ name, href, color, className }: { name: string; href: string; color: string; className?: string }) {
  const hue = glowHue(color);
  return (
    <Link href={href} data-nav-target className={cx("ow-tap inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold", className)} style={{ backgroundColor: mix(hue, 24, "var(--color-surface)") }}>
      <span aria-hidden className="h-2 w-2 rounded-full" style={{ backgroundColor: hue }} />
      {name}
    </Link>
  );
}

function BrowseTile({ name, href, coverId }: { name: string; href: string; coverId?: string }) {
  const { catalog } = useCatalog();
  const cover = coverId ? catalog?.byId.get(coverId)?.cover : undefined;
  const hue = glowHue(cover?.color);
  return (
    <Link
      href={href}
      data-nav-target
      className="ow-tap relative block aspect-[16/9] overflow-hidden rounded-card p-3.5 shadow-rim sm:aspect-[4/3] sm:p-4"
      style={{ backgroundImage: `linear-gradient(150deg, ${mix(hue, 46, "var(--color-surface)")}, ${mix(hue, 10, "var(--color-surface)")})` }}
    >
      <span className="relative z-10 block max-w-[78%] break-words font-display text-base font-semibold leading-tight text-essential sm:text-xl">{name}</span>
      {cover && <Cover image={cover} className="absolute! -bottom-2 -right-3 aspect-square h-[58%] rotate-[18deg] shadow-cover sm:h-[52%]" />}
    </Link>
  );
}

export function Browse() {
  const { catalog } = useCatalog();
  const tracks = catalog?.tracks ?? [];
  return (
    <section>
      <h2 className="eyebrow px-4 pb-3 pt-8 font-sans sm:px-6">Browse all</h2>
      <div className="grid grid-cols-2 gap-3 px-4 pb-4 sm:grid-cols-[repeat(auto-fill,minmax(180px,1fr))] sm:gap-4 sm:px-6">
        <BrowseTile name="Recently added" href="/genre/new" coverId={tracks[0]?.id} />
        <BrowseTile name="Made For You" href="/" coverId={tracks[1]?.id} />
        <BrowseTile name="Charts" href="/genre/charts" coverId={tracks[2]?.id} />
        {catalog?.genres.map((g) => (
          <BrowseTile key={g.key} name={g.name} href={`/genre/${g.key}`} coverId={g.coverTrackId} />
        ))}
      </div>
    </section>
  );
}

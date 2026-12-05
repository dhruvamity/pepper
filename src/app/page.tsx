"use client";

import Link from "next/link";
import useSWR from "swr";
import { Avatar, TopBar } from "@/components/nav/top-bar";
import { Section } from "@/components/ui/cards";
import { EmptyState } from "@/components/ui/collection";
import { AlbumCard, ArtistCard, MixCard, PlaylistCard, TrackCard } from "@/components/ui/media";
import { fetcher } from "@/lib/client/api";
import { useCatalog } from "@/lib/client/catalog";
import { useMe } from "@/lib/client/me";
import { useAppMode } from "@/lib/client/mode";
import { useUI } from "@/lib/client/ui";
import { homeExcludedPlaylist } from "@/lib/home-exclusions";
import type { HomeSection, MixSummary, Playlist } from "@/lib/types";
import { greeting, shade } from "@/lib/util";

function filterCachedHomeSections(sections: HomeSection[], playlists: Iterable<Playlist> | undefined, catalog: ReturnType<typeof useCatalog>["catalog"]) {
  const sleepPlaylist = homeExcludedPlaylist(playlists);
  if (!sleepPlaylist?.trackIds.length || !catalog) return sections;
  const excluded = new Set(sleepPlaylist.trackIds);

  return sections.flatMap((section) => {
    if (section.kind === "tracks") {
      const items = (section.items as string[]).filter((id) => !excluded.has(id));
      return items.length ? [{ ...section, items }] : [];
    }
    if (section.kind === "mixes") {
      const items = (section.items as MixSummary[]).flatMap((mix) => {
        const trackIds = mix.trackIds.filter((id) => !excluded.has(id));
        if (!trackIds.length) return [];
        const coverTrackIds = mix.coverTrackIds.filter((id) => !excluded.has(id));
        return [{ ...mix, trackIds, coverTrackIds: coverTrackIds.length ? coverTrackIds : trackIds.slice(0, 4) }];
      });
      return items.length ? [{ ...section, items }] : [];
    }
    if (section.kind === "albums") {
      const items = (section.items as string[]).filter((id) => catalog.albums.get(id)?.trackIds.some((trackId) => !excluded.has(trackId)));
      return items.length ? [{ ...section, items }] : [];
    }
    if (section.kind === "artists") {
      const items = (section.items as string[]).filter((id) => catalog.artists.get(id)?.trackIds.some((trackId) => !excluded.has(trackId)));
      return items.length ? [{ ...section, items }] : [];
    }
    return [section];
  });
}

function SectionView({ section }: { section: HomeSection }) {
  const { catalog } = useCatalog();
  if (!catalog) return null;
  if (section.kind === "mixes") {
    return (
      <Section title={section.title} rail>
        {(section.items as MixSummary[]).map((m) => (
          <MixCard key={m.id} mix={m} />
        ))}
      </Section>
    );
  }
  if (section.kind === "tracks") {
    const ids = (section.items as string[]).filter((id) => catalog.byId.has(id));
    if (!ids.length) return null;
    const ctx = { type: "home" as const, id: section.id, name: section.title };
    if (section.id === "recent") {
      return (
        <section className="mt-5 px-4 sm:px-6">
          <h2 className="mb-3 text-[22px] font-bold tracking-tight sm:text-2xl">{section.title}</h2>
          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
            {ids.map((id, i) => (
              <TrackCard key={id} track={catalog.byId.get(id)!} list={ids} index={i} ctx={ctx} compact />
            ))}
          </div>
        </section>
      );
    }
    return (
      <Section title={section.title} subtitle={section.subtitle} limit={12}>
        {ids.map((id, i) => (
          <TrackCard key={id} track={catalog.byId.get(id)!} list={ids} index={i} ctx={ctx} reason={section.reasons?.[id]} />
        ))}
      </Section>
    );
  }
  if (section.kind === "albums") {
    const albums = (section.items as string[]).map((id) => catalog.albums.get(id)).filter(Boolean);
    if (!albums.length) return null;
    return (
      <Section title={section.title} limit={12}>
        {albums.map((a) => (
          <AlbumCard key={a!.id} album={a!} />
        ))}
      </Section>
    );
  }
  if (section.kind === "playlists") {
    const lists = (section.items as string[]).map((id) => catalog.playlists.get(id)).filter((p) => p && p.trackIds.length);
    if (!lists.length) return null;
    return (
      <Section title={section.title} subtitle={section.subtitle} rail>
        {lists.map((p) => (
          <PlaylistCard key={p!.id} playlist={p!} />
        ))}
      </Section>
    );
  }
  if (section.kind === "artists") {
    const artists = (section.items as string[]).map((id) => catalog.artists.get(id)).filter(Boolean);
    if (!artists.length) return null;
    return (
      <Section title={section.title} limit={12}>
        {artists.map((a) => (
          <ArtistCard key={a!.id} artist={a!} />
        ))}
      </Section>
    );
  }
  return null;
}

export default function HomePage() {
  const { mode } = useAppMode();
  const isSalt = mode === "salt";
  const { catalog, isLoading, error: catalogError, refresh } = useCatalog();
  const { data: me } = useMe();
  const {
    data,
    isLoading: homeLoading,
    error: homeError,
    mutate: reloadHome,
  } = useSWR<{ sections: HomeSection[] }>(isSalt ? "/api/home?mode=salt" : "/api/home", fetcher, { refreshInterval: 60_000, dedupingInterval: 10_000 });
  const loadError = (!catalog && catalogError) || (!data && homeError) ? ((catalogError ?? homeError) as Error) : null;
  const openProfile = useUI((s) => s.setProfileOpen);
  const sections = filterCachedHomeSections(data?.sections ?? [], catalog?.playlists.values(), catalog);

  return (
    <div className="relative">
      <div
        className="pointer-events-none absolute inset-x-0 top-0 h-[332px]"
        style={{
          background: isSalt
            ? "linear-gradient(180deg, rgba(14, 38, 88, 0.8) 0%, rgba(7, 12, 26, 0) 100%)"
            : `linear-gradient(180deg, ${shade("#3a2f6e", 0.35)} 0%, #121212 100%)`,
        }}
      />
      <TopBar showBack={false}>
        <button type="button" onClick={() => openProfile(true)} className="md:hidden" aria-label="Account">
          <Avatar size={32} />
        </button>
        <span className="hidden md:block" />
      </TopBar>
      <div className="relative">
        <div className="flex flex-col gap-1 px-4 sm:px-6 mb-2">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight sm:text-[32px]">
              {isSalt ? "Salt Deep Focus Universe" : greeting()}
            </h1>
            {isSalt && (
              <span className="rounded-full bg-[#4F9DFF]/20 border border-[#4F9DFF]/30 px-2 py-0.5 text-[10px] font-bold text-[#4F9DFF] uppercase tracking-wider">
                Cosmos · 570+ Soundscapes
              </span>
            )}
          </div>
          {isSalt && (
            <p className="text-xs text-[#8ea3c7] sm:text-sm">
              Daily-shuffled brain.fm soundscapes calibrated for deep focus, creative ideation, and unattended all-day playback.
            </p>
          )}
        </div>

        {(isLoading || homeLoading) && !data && (
          <div className="grid animate-pulse grid-cols-2 gap-2 px-4 sm:gap-4 sm:px-6 lg:grid-cols-3">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="h-14 rounded bg-white/10 sm:h-16" />
            ))}
          </div>
        )}

        {loadError && !(isLoading || homeLoading) && (
          <EmptyState
            title="Couldn't load your music"
            body={loadError.message || "Something went wrong on the server."}
            action={
              <button
                type="button"
                onClick={() => {
                  void refresh();
                  void reloadHome();
                }}
                className="rounded-full bg-white px-8 py-3 font-bold text-black hover:scale-105"
              >
                Try again
              </button>
            }
          />
        )}

        {catalog && catalog.tracks.length === 0 && (
          <EmptyState
            title="Your library is empty"
            body={me?.user.isAdmin ? "Upload your first songs — covers, titles, artists and lyrics are picked up automatically." : "An admin needs to upload some music first."}
            action={
              me?.user.isAdmin ? (
                <Link href="/admin/upload" className="rounded-full bg-accent px-8 py-3 font-bold text-black hover:scale-105">
                  Upload music
                </Link>
              ) : undefined
            }
          />
        )}

        {sections
          .filter((s) => s.kind !== "shortcuts")
          .map((s) => (
            <SectionView key={s.id} section={s} />
          ))}
      </div>
    </div>
  );
}

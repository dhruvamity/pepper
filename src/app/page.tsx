"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { Fragment } from "react";
import useSWR from "swr";
import { Button, buttonClass } from "@/components/kit/button";
import { Plate } from "@/components/kit/plate";
import { Avatar, TopBar } from "@/components/nav/top-bar";
import { Section } from "@/components/ui/cards";
import { EmptyState } from "@/components/ui/collection";
import { FocusRing } from "@/components/ui/focus-ring";
import { HomePromos } from "@/components/ui/home-promos";
import { AlbumCard, ArtistCard, MixCard, PlaylistCard, TrackCard } from "@/components/ui/media";
import { OnboardingCard } from "@/components/ui/onboarding-card";
import { ShortcutTiles } from "@/components/ui/shortcut-tiles";
import { fetcher } from "@/lib/client/api";
import { useCatalog } from "@/lib/client/catalog";
import { useMe } from "@/lib/client/me";
import { useAppMode } from "@/lib/client/mode";
import { useUI } from "@/lib/client/ui";
import { homeExcludedPlaylist } from "@/lib/home-exclusions";
import type { HomeSection, MixSummary, Playlist } from "@/lib/types";
import { homeShortcuts } from "@/lib/home-shortcuts";
import { glowHue, greeting } from "@/lib/util";

// Salt's ambient visual stays out of Pepper's bundle.
const SaltOrb = dynamic(() => import("@/components/salt/orb"), { ssr: false });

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
        <section className="mt-6 px-4 sm:px-6">
          <h2 className="mb-3 text-[22px] font-semibold leading-tight tracking-tight sm:text-2xl">{section.title}</h2>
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
  const loading = (isLoading || homeLoading) && !data;

  const mixes = (sections.find((s) => s.kind === "mixes")?.items ?? []) as MixSummary[];
  const recentIds = (sections.find((s) => s.id === "recent")?.items ?? []) as string[];
  const shortcuts =
    !isSalt && catalog && data
      ? homeShortcuts({
          hasLikes: Object.keys(me?.library.likes ?? {}).some((id) => catalog.byId.has(id)),
          recentAlbumIds: recentIds.flatMap((id) => catalog.byId.get(id)?.album.id ?? []),
          mixIds: mixes.map((m) => m.id),
          ownPlaylistIds: (me?.playlists ?? []).filter((p) => p.trackIds.length).map((p) => p.id),
          savedPlaylistIds: Object.keys(me?.library.playlists ?? {}).filter((id) => catalog.playlists.has(id)),
          newestAlbumIds: [...catalog.albums.values()].sort((a, b) => b.createdAt - a.createdAt).slice(0, 8).map((a) => a.id),
        })
      : [];
  const shelves = sections.filter((s) => s.kind !== "shortcuts");
  // Announcements follow the curated playlists (or the first shelves), so music stays above the fold.
  const curatedAt = shelves.findIndex((s) => s.id === "shared-playlists");
  const promoAfter = curatedAt >= 0 ? curatedAt : Math.min(1, shelves.length - 1);
  // The greeting plate glows in the colour of whatever was played last.
  const hue = isSalt ? "var(--color-accent)" : glowHue(catalog?.byId.get(recentIds[0])?.cover?.color);

  return (
    <div className="pb-6">
      <TopBar showBack={false}>
        <button type="button" onClick={() => openProfile(true)} className="rounded-full md:hidden" aria-label="Account">
          <Avatar size={32} />
        </button>
        <span className="hidden md:block" />
      </TopBar>

      <div className="px-2 sm:px-4">
        <Plate hue={hue} glow={0.34} grain className={isSalt ? "flex min-h-[132px] items-center p-4 sm:min-h-[168px] sm:p-6" : "p-4 sm:p-5"}>
          {isSalt && <SaltOrb className="absolute inset-y-0 right-0 aspect-square h-full" />}
          <h1 className={`text-[28px] font-semibold leading-tight tracking-tight sm:text-[34px] ${isSalt ? "relative max-w-[62%]" : ""}`}>{isSalt ? "Salt Deep Focus Universe" : greeting()}</h1>
          {!isSalt &&
            (loading ? (
              <div aria-hidden className="mt-4 grid animate-pulse grid-cols-2 gap-2 lg:grid-cols-4">
                {Array.from({ length: 4 }, (_, i) => (
                  <div key={i} className="h-14 rounded-control bg-well" />
                ))}
              </div>
            ) : (
              <ShortcutTiles shortcuts={shortcuts} mixes={mixes} className="mt-4" />
            ))}
        </Plate>
      </div>

      <OnboardingCard />

      {isSalt && (
        <div className="mt-3 space-y-3 px-2 sm:px-4">
          <HomePromos mix={mixes[0]} />
          <FocusRing mix={mixes[0]} />
        </div>
      )}

      {loading && (
        <div aria-hidden className="mt-6 animate-pulse px-4 sm:px-6">
          <div className="h-6 w-44 rounded-control bg-well" />
          <div className="mt-4 flex gap-3 overflow-hidden">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="h-[196px] w-[150px] shrink-0 rounded-card bg-well sm:h-[230px] sm:w-[164px]" />
            ))}
          </div>
        </div>
      )}

      {loadError && !(isLoading || homeLoading) && (
        <EmptyState
          title="Couldn't load your music"
          body={loadError.message || "Something went wrong on the server."}
          action={
            <Button
              variant="primary"
              size="lg"
              onClick={() => {
                void refresh();
                void reloadHome();
              }}
            >
              Try again
            </Button>
          }
        />
      )}

      {catalog && catalog.tracks.length === 0 && (
        <EmptyState
          title="Your library is empty"
          body={me?.user.isAdmin ? "Upload your first songs — covers, titles, artists and lyrics are picked up automatically." : "An admin needs to upload some music first."}
          action={
            me?.user.isAdmin ? (
              <Link href="/admin/upload" className={buttonClass({ variant: "primary", size: "lg" })}>
                Upload music
              </Link>
            ) : undefined
          }
        />
      )}

      {shelves.map((s, i) => (
        <Fragment key={s.id}>
          <SectionView section={s} />
          {i === promoAfter && !isSalt && <HomePromos className="mt-7 px-2 sm:px-4" />}
        </Fragment>
      ))}
    </div>
  );
}

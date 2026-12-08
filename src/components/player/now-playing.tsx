"use client";

import { jamButtonLabel, setJamOpen, useJam } from "@/lib/client/jam";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/client/api";
import { artistImage, useCatalog } from "@/lib/client/catalog";
import { useLibraryActions } from "@/lib/client/me";
import { shareLink } from "@/lib/client/player/radio";
import { upcomingFromContext, usePlayer } from "@/lib/client/player/store";
import { useUI } from "@/lib/client/ui";
import { formatCount, glowHue } from "@/lib/util";
import { ChevronDownIcon, HeartIcon, LyricsIcon, MoreIcon, QueueIcon, RepeatIcon, ShareIcon, ShuffleIcon, SpeakerIcon, UsersIcon } from "../icons";
import { Button } from "../kit/button";
import { mix } from "../kit/color";
import { cx } from "../kit/cx";
import { Plate } from "../kit/plate";
import { PillToggles } from "../kit/widgets/pill-toggles";
import { Cover } from "../ui/cover";
import { IconButton } from "../ui/play-button";
import { ArtistLinks } from "../ui/track-row";
import { useAlexaPlayback } from "./alexa-playback";
import { Marquee, SeekBar, TransportControls } from "./controls";
import { LyricsView, useLyrics } from "./lyrics";

const CONTEXT_LABEL: Record<string, string> = {
  album: "Playing from album",
  artist: "Playing from artist",
  playlist: "Playing from playlist",
  liked: "Playing from your library",
  search: "Playing from search",
  home: "Playing from home",
  mix: "Playing from your mix",
  radio: "Playing from radio",
  autoplay: "Autoplay",
  genre: "Playing from genre",
  track: "Playing song",
  queue: "Playing from queue",
  other: "Now playing",
};

const heading = (title: string, action?: React.ReactNode) => (
  <div className="flex min-h-8 items-center justify-between gap-3">
    <h3 className="eyebrow">{title}</h3>
    {action}
  </div>
);

export function NowPlaying() {
  const alexa = useAlexaPlayback();
  const jam = useJam(jamButtonLabel);
  const view = usePlayer((s) => s.view);
  const id = usePlayer((s) => s.currentId);
  const context = usePlayer((s) => s.context);
  const currentFrom = usePlayer((s) => s.currentFrom);
  const shuffle = usePlayer((s) => s.shuffle);
  const repeat = usePlayer((s) => s.repeat);
  const { catalog } = useCatalog();
  const { isLiked, toggleLike, isFollowing, toggleFollow } = useLibraryActions();
  const openMenu = useUI((s) => s.openTrackMenu);
  const openCredits = useUI((s) => s.openCredits);
  const router = useRouter();
  const [words, setWords] = useState(false);
  const t = id ? catalog?.byId.get(id) : undefined;
  const open = view === "now" && Boolean(t);
  const { data: full } = useLyrics(id, open);
  const mainArtist = t ? catalog?.artists.get(t.artists[0].id) : undefined;
  const { data: artistStats } = useSWR<{ monthlyPlays: number }>(open && mainArtist ? `/api/artists/${mainArtist.id}` : null, fetcher);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && usePlayer.getState().setView("none");
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (!open || !t) return null;
  const hue = glowHue(t.cover?.color);
  const close = () => usePlayer.getState().setView("none");
  const go = (href: string) => {
    close();
    router.push(href);
  };
  const liked = isLiked(t.id);
  const lyrics = full?.lyrics;
  const hasLyrics = Boolean(lyrics && (lyrics.plain || lyrics.synced?.length));
  const showWords = words && hasLyrics;
  const ctxLabel = currentFrom === "queue" ? CONTEXT_LABEL.queue : CONTEXT_LABEL[context?.type ?? "other"];
  const upcoming = upcomingFromContext(usePlayer.getState(), 3);

  return (
    <div className="fixed inset-0 z-[60] animate-slide-up overflow-y-auto bg-surface" role="dialog" aria-label="Now playing">
      {/* The cover's colour fills the screen: the one atmospheric moment. */}
      <div aria-hidden className="pointer-events-none fixed inset-0 isolate overflow-hidden">
        <div className="absolute inset-0" style={{ backgroundImage: `radial-gradient(140% 80% at 50% -8%, ${mix(hue, 62)} 0%, ${mix(hue, 20)} 48%, transparent 76%)` }} />
        <div className="ow-glow" style={{ "--glow": hue, opacity: 0.34 } as React.CSSProperties} />
        <div className="ow-grain" />
      </div>
      <div className="relative mx-auto flex min-h-dvh w-full max-w-6xl flex-col px-5 pb-10 pt-[max(12px,env(safe-area-inset-top))] sm:px-6 lg:grid lg:grid-cols-[1fr_420px] lg:gap-12 lg:px-10">
        <div className="flex min-h-[calc(100dvh-24px)] flex-col lg:min-h-0 lg:justify-center lg:py-10">
          <header className="flex items-center justify-between py-2 lg:absolute lg:inset-x-10 lg:top-4">
            <IconButton large label="Close now playing" onClick={close} className="-ml-2 text-essential!">
              <ChevronDownIcon size={22} />
            </IconButton>
            <div className="min-w-0 px-2 text-center">
              <div className="eyebrow text-essential/75!">{ctxLabel}</div>
              {context?.name && currentFrom === "context" && (
                <button type="button" onClick={() => context.href && go(context.href)} className="max-w-[60vw] truncate text-[13px] font-semibold text-essential hover:underline">
                  {context.name}
                </button>
              )}
            </div>
            <IconButton large label="More options" onClick={() => openMenu(t.id, context ?? undefined)} className="-mr-2 text-essential!">
              <MoreIcon size={24} />
            </IconButton>
          </header>

          <div className="flex flex-1 items-center justify-center py-5 lg:py-10">
            {showWords && (
              <div className="h-[min(88vw,52dvh)] w-full md:hidden">
                <LyricsView trackId={t.id} lyrics={lyrics!} />
              </div>
            )}
            <Cover
              image={t.cover}
              size="lg"
              eager
              rounded="rounded-card"
              className={cx("aspect-square w-full max-w-[min(88vw,52dvh)] shadow-float lg:max-w-[min(520px,60dvh)]", showWords && "max-md:hidden")}
            />
          </div>

          <div className="w-full lg:mx-auto lg:max-w-[520px]">
            <div className="flex items-center gap-3">
              <div className="min-w-0 flex-1">
                <h2>
                  <Marquee text={t.title} className="text-[26px] font-semibold leading-tight tracking-tight text-essential sm:text-3xl" />
                </h2>
                {t.subtitle && <div className="truncate text-sm text-essential/70">{t.subtitle}</div>}
                <ArtistLinks artists={t.artists} className="block truncate text-base text-essential/70" />
              </div>
              <IconButton large label={liked ? "Remove from Liked Songs" : "Save to Liked Songs"} onClick={() => toggleLike(t.id)} className={liked ? "text-accent!" : "text-essential!"}>
                <HeartIcon filled={liked} size={26} />
              </IconButton>
            </div>
            <div className="mt-4">
              <SeekBar thumb />
            </div>
            <div className="mt-2">
              <TransportControls size="lg" />
            </div>
            <PillToggles
              label="Playback options"
              className="mt-4 md:hidden"
              items={[
                { id: "shuffle", label: "Shuffle", icon: <ShuffleIcon size={18} />, pressed: shuffle, onToggle: () => usePlayer.getState().setShuffle(!shuffle) },
                { id: "repeat", label: repeat === "one" ? "Repeat one" : "Repeat", icon: <RepeatIcon one={repeat === "one"} size={18} />, pressed: repeat !== "off", onToggle: () => usePlayer.getState().cycleRepeat() },
                { id: "lyrics", label: "Lyrics", icon: <LyricsIcon size={18} />, pressed: showWords, onToggle: () => setWords(!words), disabled: !hasLyrics },
              ]}
            />
            <div className="mt-3 flex items-center justify-between">
              <IconButton large label="Share" onClick={() => shareLink(`/track/${t.id}`, t.title)}>
                <ShareIcon size={20} />
              </IconButton>
              {alexa.available && (
                <IconButton large label="Play on Alexa" onClick={() => alexa.open(t)}>
                  <SpeakerIcon size={20} />
                </IconButton>
              )}
              <IconButton large label={jam} active={jam !== "Jam"} onClick={() => setJamOpen(true)}>
                <UsersIcon size={20} />
              </IconButton>
              <IconButton large label="Queue" onClick={() => usePlayer.getState().setView("queue")}>
                <QueueIcon size={22} />
              </IconButton>
            </div>
          </div>
        </div>

        <div className="no-scrollbar space-y-3 pb-6 lg:overflow-y-auto lg:py-20">
          <Plate as="section" hue={hue} glow={hasLyrics ? 0.35 : 0} className={cx("p-5", showWords && "max-md:hidden")}>
            {heading("Lyrics")}
            {hasLyrics ? (
              <div className="mt-2">
                <LyricsView trackId={t.id} lyrics={lyrics!} compact />
              </div>
            ) : (
              <p className="mt-1 text-sm text-subdued">No lyrics for this song yet.</p>
            )}
          </Plate>

          {mainArtist && (
            <Plate as="section" className="overflow-hidden">
              <button type="button" onClick={() => go(`/artist/${mainArtist.id}`)} className="relative block w-full text-left">
                <Cover image={artistImage(mainArtist)} size="lg" className="aspect-[16/10] w-full" rounded="" kind="artist" />
                <span aria-hidden className="absolute inset-0 bg-gradient-to-b from-black/60 to-transparent to-45%" />
                <span className="eyebrow absolute left-5 top-4 text-essential!">About the artist</span>
              </button>
              <div className="flex items-center justify-between gap-4 p-4 pl-5">
                <div className="min-w-0">
                  <Link href={`/artist/${mainArtist.id}`} onClick={close} className="block truncate font-display text-xl font-semibold hover:underline">
                    {mainArtist.name}
                  </Link>
                  <div className="meta text-[13px] text-subdued">{artistStats ? `${formatCount(artistStats.monthlyPlays)} plays this month` : `${mainArtist.trackIds.length} songs`}</div>
                </div>
                <Button size="sm" onClick={() => toggleFollow(mainArtist.id)}>
                  {isFollowing(mainArtist.id) ? "Following" : "Follow"}
                </Button>
              </div>
            </Plate>
          )}

          <Plate as="section" className="p-5">
            {heading(
              "Credits",
              <Button variant="ghost" size="sm" onClick={() => openCredits(t.id)}>
                Show all
              </Button>,
            )}
            <ul className="mt-3 space-y-3 text-sm">
              {t.artists.map((a) => (
                <li key={a.id}>
                  <div className="font-semibold">{a.name}</div>
                  <div className="text-subdued">Main Artist</div>
                </li>
              ))}
              {t.film && (
                <li>
                  <div className="font-semibold">{t.film}</div>
                  <div className="text-subdued">Film</div>
                </li>
              )}
            </ul>
          </Plate>

          {upcoming.length > 0 && (
            <Plate as="section" className="p-5">
              {heading(
                "Next in queue",
                <Button variant="ghost" size="sm" onClick={() => usePlayer.getState().setView("queue")}>
                  Open queue
                </Button>,
              )}
              <ul className="mt-2 space-y-1">
                {upcoming.map((u) => {
                  const n = catalog?.byId.get(u.id);
                  if (!n) return null;
                  return (
                    <li key={u.index}>
                      <button type="button" onClick={() => usePlayer.getState().jumpToContext(u.index)} className="-mx-2 flex w-[calc(100%+16px)] items-center gap-3 rounded-control p-2 text-left">
                        <Cover image={n.cover} className="h-12 w-12 shrink-0" />
                        <span className="min-w-0">
                          <span className="block truncate font-semibold">{n.title}</span>
                          <span className="block truncate text-sm text-subdued">{n.artists.map((a) => a.name).join(", ")}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </Plate>
          )}
        </div>
      </div>
    </div>
  );
}

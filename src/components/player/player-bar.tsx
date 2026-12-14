"use client";

import Link from "next/link";
import { useRef } from "react";
import { useCatalog } from "@/lib/client/catalog";
import { jamButtonLabel, setJamOpen, setSharedJamVolume, useJam } from "@/lib/client/jam";
import { useLibraryActions } from "@/lib/client/me";
import { usePlayer } from "@/lib/client/player/store";
import { useUI } from "@/lib/client/ui";
import { glowHue } from "@/lib/util";
import { HeartIcon, LyricsIcon, QueueIcon, SettingsIcon, SpeakerIcon, UsersIcon, VolumeIcon } from "../icons";
import { Plate } from "../kit/plate";
import { Cover } from "../ui/cover";
import { IconButton } from "../ui/play-button";
import { ArtistLinks } from "../ui/track-row";
import { useAlexaPlayback } from "./alexa-playback";
import { SeekBar, TransportControls } from "./controls";
import { PopOutButton } from "./pop-out";

/** Desktop player: a floating dock over the bottom of the page. */
export function PlayerBar() {
  const { catalog } = useCatalog();
  const id = usePlayer((s) => s.currentId);
  const view = usePlayer((s) => s.view);
  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  const sleeping = usePlayer((s) => s.sleepAt !== null || s.sleepAfterTrack);
  const { isLiked, toggleLike } = useLibraryActions();
  const alexa = useAlexaPlayback();
  const jam = useJam(jamButtonLabel);
  const isHost = useJam((s) => Boolean(s.room && s.room.hostUid === s.uid));
  const lastAudibleVolume = useRef(1);
  const t = id ? catalog?.byId.get(id) : undefined;
  const st = usePlayer.getState;
  const setVolume = (next: number) => {
    if (next > 0) lastAudibleVolume.current = next;
    else if (volume > 0) lastAudibleVolume.current = volume;
    st().setVolume(next);
    if (isHost) setSharedJamVolume(next);
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-0 z-40 hidden h-[var(--player-bar-h)] p-2 pt-1.5 md:block">
      <Plate
        float
        hue={t ? glowHue(t.cover?.color) : undefined}
        glow={0.26}
        aria-label="Player"
        as="section"
        className="ow-dock pointer-events-auto grid h-full grid-cols-[minmax(180px,1fr)_minmax(320px,2fr)_minmax(180px,1fr)] items-center gap-4 px-4"
      >
        <div className="flex min-w-0 items-center gap-3">
          {t ? (
            <>
              <button type="button" onClick={() => st().setView("now")} aria-label="Open now playing" className="shrink-0 rounded-cover">
                <Cover image={t.cover} className="h-14 w-14" />
              </button>
              <div className="min-w-0">
                <Link href={`/album/${t.album.id}`} className="block truncate text-sm font-semibold text-essential hover:underline">
                  {t.title}
                </Link>
                <ArtistLinks artists={t.artists} className="block truncate text-xs text-subdued" />
              </div>
              <IconButton label={isLiked(t.id) ? "Remove from Liked Songs" : "Save to Liked Songs"} onClick={() => toggleLike(t.id)} className={isLiked(t.id) ? "text-accent!" : undefined}>
                <HeartIcon filled={isLiked(t.id)} size={18} />
              </IconButton>
            </>
          ) : (
            <span className="text-sm text-subdued">Pick something to play</span>
          )}
        </div>
        <div className="flex w-full max-w-[720px] flex-col items-center gap-1 justify-self-center">
          <TransportControls />
          <SeekBar compact />
        </div>
        <div className="flex items-center justify-end gap-1.5">
          {t && alexa.available && (
            <IconButton label="Play on Alexa" onClick={() => alexa.open(t)}>
              <SpeakerIcon size={18} />
            </IconButton>
          )}
          <IconButton label={jam} active={jam !== "Jam"} onClick={() => setJamOpen(true)} className="gap-1.5">
            <UsersIcon size={18} />
            {jam !== "Jam" && <span className="hidden text-xs font-semibold lg:inline">{jam}</span>}
          </IconButton>
          <IconButton label="Lyrics & now playing" active={view === "now"} onClick={() => st().setView(view === "now" ? "none" : "now")} disabled={!t}>
            <LyricsIcon size={18} />
          </IconButton>
          <PopOutButton track={t} />
          <IconButton label="Playback settings" active={sleeping} onClick={() => useUI.getState().setPlaybackSettingsOpen(true)}>
            <SettingsIcon size={18} />
          </IconButton>
          <IconButton label="Queue" active={view === "queue"} onClick={() => st().setView(view === "queue" ? "none" : "queue")}>
            <QueueIcon size={18} />
          </IconButton>
          <IconButton label={muted ? "Unmute" : "Mute"} onClick={() => (isHost ? setVolume(muted ? lastAudibleVolume.current : 0) : st().toggleMute())}>
            <VolumeIcon size={18} level={muted ? 0 : volume} />
          </IconButton>
          <input
            type="range"
            aria-label="Volume"
            min={0}
            max={1}
            step={0.01}
            value={muted ? 0 : volume}
            onChange={(e) => setVolume(e.target.valueAsNumber)}
            className="range w-24"
            style={{ "--pct": `${(muted ? 0 : volume) * 100}%` } as React.CSSProperties}
          />
        </div>
      </Plate>
    </div>
  );
}

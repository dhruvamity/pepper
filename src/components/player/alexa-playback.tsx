"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
import useSWR from "swr";
import type { AlexaSpeaker } from "@/lib/alexa";
import { api, fetcher } from "@/lib/client/api";
import { inJam } from "@/lib/client/jam";
import { usePlayer } from "@/lib/client/player/store";
import { toast } from "@/lib/client/toast";
import type { CatalogTrack } from "@/lib/types";
import { Sheet } from "../ui/sheet";
import { SpeakerIcon } from "@/components/icons";

const endpoint = "/api/alexa";
type Song = Pick<CatalogTrack, "id" | "title" | "durationMs">;
const AlexaPlayback = createContext<{ available: boolean; open(song: Song): void } | null>(null);

export function useAlexaPlayback() {
  const playback = useContext(AlexaPlayback);
  if (!playback) throw new Error("useAlexaPlayback must be used inside <AlexaPlaybackProvider>");
  return playback;
}

export function AlexaPlaybackProvider({ children }: { children: React.ReactNode }) {
  const { data } = useSWR<{ speakers: AlexaSpeaker[]; setupMessage?: string }>(endpoint, fetcher);
  const [song, setSong] = useState<Song | null>(null);
  const speakers = data?.speakers ?? [];
  const available = speakers.length > 0 || Boolean(data?.setupMessage);

  return (
    <AlexaPlayback.Provider value={{ available, open: setSong }}>
      {children}
      {song && <AlexaSpeakerPicker key={song.id} song={song} speakers={speakers} setupMessage={data?.setupMessage} onClose={() => setSong(null)} />}
    </AlexaPlayback.Provider>
  );
}

function AlexaSpeakerPicker({ song, speakers, setupMessage, onClose }: { song: Song; speakers: AlexaSpeaker[]; setupMessage?: string; onClose: () => void }) {
  const [sending, setSending] = useState<AlexaSpeaker | null>(null);
  const [error, setError] = useState<string | null>(null);
  const request = useRef<AbortController | null>(null);
  useEffect(() => () => request.current?.abort(), []);

  async function send(speaker: AlexaSpeaker) {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setSending(speaker);
    setError(null);
    const before = usePlayer.getState();
    const handoff = !inJam() && before.currentId === song.id && before.playing;
    try {
      await api(endpoint, { body: { trackId: song.id, speakerId: speaker.id }, signal: controller.signal });
      if (controller.signal.aborted) return;
      const player = usePlayer.getState();
      if (handoff && !inJam() && player.currentId === song.id && player.restartToken === before.restartToken && player.playing) {
        player.setPlaying(false);
      }
      toast(`Playback requested on ${speaker.name}`);
      onClose();
    } catch (err) {
      if (!controller.signal.aborted) setError(err instanceof Error ? err.message : "Couldn't send this song to Alexa");
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setSending(null);
    }
  }

  return (
    <Sheet open onClose={() => { if (!request.current) onClose(); }} label="Play on Alexa">
      <div className="border-b border-white/10 px-5 py-4">
        <h2 className="text-lg font-bold text-white">Play on Alexa</h2>
        <p className="truncate text-sm text-subdued">{song.title}</p>
      </div>
      <div className="py-2" aria-busy={Boolean(sending)}>
        {speakers.map((speaker) => {
          const needsFlow = speaker.maxDurationMs !== undefined && song.durationMs > speaker.maxDurationMs;
          return (
            <button key={speaker.id} type="button" disabled={Boolean(sending) || needsFlow} onClick={() => void send(speaker)} className="flex w-full items-center gap-4 px-5 py-3 text-left font-medium text-white hover:bg-white/10 disabled:opacity-50">
              <SpeakerIcon className="shrink-0 text-subdued" size={20} />
              <span className="min-w-0">
                <span className="block truncate">{speaker.name}</span>
                {needsFlow && <span className="block text-xs text-subdued">Set up Long audio Flow “Pepper: {speaker.id}” for this song.</span>}
              </span>
            </button>
          );
        })}
        {!speakers.length && <p className="px-5 py-3 text-sm text-subdued">{setupMessage ?? "No Alexa speakers are available."}</p>}
      </div>
      {sending && <p role="status" className="px-5 pb-4 text-sm text-subdued">Sending to {sending.name}…</p>}
      {error && <p role="alert" className="px-5 pb-4 text-sm text-danger">{error}</p>}
    </Sheet>
  );
}

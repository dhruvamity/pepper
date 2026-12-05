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
  // The last song stays while the picker animates out.
  const [picker, setPicker] = useState<{ song: Song; open: boolean } | null>(null);
  const speakers = data?.speakers ?? [];
  const available = speakers.length > 0 || Boolean(data?.setupMessage);

  return (
    <AlexaPlayback.Provider value={{ available, open: (song) => setPicker({ song, open: true }) }}>
      {children}
      {picker && (
        <AlexaSpeakerPicker
          key={picker.song.id}
          open={picker.open}
          song={picker.song}
          speakers={speakers}
          setupMessage={data?.setupMessage}
          onClose={() => setPicker((p) => p && { ...p, open: false })}
        />
      )}
    </AlexaPlayback.Provider>
  );
}

function AlexaSpeakerPicker({ open, song, speakers, setupMessage, onClose }: { open: boolean; song: Song; speakers: AlexaSpeaker[]; setupMessage?: string; onClose: () => void }) {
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
    <Sheet open={open} onClose={() => { if (!request.current) onClose(); }} label="Play on Alexa">
      <div className="px-5 pb-3 pt-4">
        <p className="eyebrow">Play on Alexa</p>
        <h2 className="truncate text-xl font-semibold">{song.title}</h2>
      </div>
      <ul className="space-y-2 px-3 pb-2" aria-busy={Boolean(sending)}>
        {speakers.map((speaker) => {
          const needsFlow = speaker.maxDurationMs !== undefined && song.durationMs > speaker.maxDurationMs;
          return (
            <li key={speaker.id}>
              <button type="button" disabled={Boolean(sending) || needsFlow} onClick={() => void send(speaker)} className="flex w-full items-center gap-3 rounded-control bg-well p-3 text-left font-medium text-essential shadow-[inset_0_0_0_1px_var(--color-hair)] disabled:opacity-50">
                <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sel">
                  <SpeakerIcon size={20} />
                </span>
                <span className="min-w-0">
                  <span className="block truncate">{speaker.name}</span>
                  {needsFlow && <span className="block text-xs text-subdued">Set up Long audio Flow “Pepper: {speaker.id}” for this song.</span>}
                </span>
              </button>
            </li>
          );
        })}
        {!speakers.length && <li className="px-2 py-3 text-sm text-subdued">{setupMessage ?? "No Alexa speakers are available."}</li>}
      </ul>
      {sending && <p role="status" className="px-5 pb-4 text-sm text-subdued">Sending to {sending.name}…</p>}
      {error && <p role="alert" className="mx-3 mb-3 rounded-control bg-danger/15 px-3 py-2.5 text-sm text-danger">{error}</p>}
    </Sheet>
  );
}

"use client";

import { api } from "../api";
import { toast } from "../toast";
import { savedTune } from "../tune";
import { tuneParams } from "../../recs/tune";
import { usePlayer } from "./store";

let radioRequest = 0;

/** Start "song radio": the seed followed by recommendations that fit it. */
export async function startRadio(seedId: string, title: string) {
  const request = ++radioRequest;
  const before = usePlayer.getState();
  try {
    const q = new URLSearchParams({ mode: "radio", limit: "40", seeds: seedId, ...tuneParams(savedTune(`radio:${seedId}`)) });
    const { items } = await api<{ items: { id: string }[] }>(`/api/radio?${q}`);
    const current = usePlayer.getState();
    if (request !== radioRequest || current.restartToken !== before.restartToken || current.playing !== before.playing) return;
    current.playList([seedId, ...items.map((i) => i.id)], 0, { type: "radio", id: seedId, name: `${title} Radio`, href: `/track/${seedId}` }, { shuffle: false });
  } catch (e) {
    if (request === radioRequest && usePlayer.getState().restartToken === before.restartToken) toast((e as Error).message, "error");
  }
}

export async function shareLink(path: string, title: string) {
  const url = new URL(path, location.origin).href;
  try {
    if (navigator.share) await navigator.share({ title, url });
    else {
      await navigator.clipboard.writeText(url);
      toast("Link copied to clipboard");
    }
  } catch {
    /* user cancelled */
  }
}

"use client";

import { create } from "zustand";
import { jamPosition, type Jam, type JamSnapshot } from "@/lib/jam";
import type { JamAction } from "@/lib/server/jam";
import { ApiError, api, getToken } from "./api";
import { setJamControls, usePlayer } from "./player/store";
import { toast } from "./toast";
import type { JamRequest } from "@/lib/types";

type Mode = "remote" | "in-person";
type Connection = "idle" | "connecting" | "live" | "reconnecting";

interface JamClient {
  room: Jam | null;
  uid: string | null;
  mode: Mode;
  open: boolean;
  blocked: boolean;
  connection: Connection;
}

export const useJam = create<JamClient>(() => ({
  room: null,
  uid: null,
  mode: "remote",
  open: false,
  blocked: false,
  connection: "idle",
}));

const storageKey = (uid: string) => `pepper.jam:${uid}`;
let listening: { controller: AbortController; session: string; token: string | null } | null = null;
let roomId: string | null = null;
let offset = 0;
let clockRtt = Infinity;
let clockSampledAt = 0;
let lastSnapshotTime = 0;
let advanceTimer: ReturnType<typeof setTimeout> | undefined;
let commands = Promise.resolve();
let entering = false;
let generation = 0;
let volumeTimer: ReturnType<typeof setTimeout> | undefined;

export function setSharedJamVolume(volume: number) {
  clearTimeout(volumeTimer);
  volumeTimer = setTimeout(() => void sendJamAction({ type: "volume", volume }), 160);
}

export const setJamOpen = (open: boolean) => useJam.setState({ open });
export const inJam = () => Boolean(useJam.getState().room);
export function jamButtonLabel(state: Pick<JamClient, "room" | "connection">) {
  if (state.connection === "reconnecting") return "Reconnecting…";
  if (state.room) return "In Jam";
  return state.connection === "connecting" ? "Joining…" : "Jam";
}

export function jamAudioEnabled() {
  const { room, mode, blocked } = useJam.getState();
  return !room || (mode === "remote" && !blocked);
}
const now = () => performance.timeOrigin + performance.now();
const serverNow = () => now() + offset;

export function jamPlaybackPosition() {
  const room = useJam.getState().room;
  return room ? jamPosition(room.playback, serverNow()) : null;
}

function syncPlayer(room: Jam, previous: Jam | null, forceSeek = false) {
  const { uid } = useJam.getState();
  const s = usePlayer.getState();
  const p = room.playback;
  const restart = p.sequence !== previous?.playback.sequence;
  const time = jamPosition(p, serverNow());
  const seek = forceSeek || previous?.playback.anchoredAt !== p.anchoredAt;
  usePlayer.setState({
    base: [],
    order: [],
    pos: -1,
    upNext: room.queue.map(({ key, id }) => ({ key, id })),
    currentId: p.track?.id ?? null,
    currentFrom: "context",
    context: { type: "jam", id: room.id, name: "Jam", href: `/jam/${room.id}` },
    playing: p.playing,
    duration: p.track?.durationMs ?? 0,
    shuffle: room.shuffle,
    repeat: room.repeat,
    lastAction: p.reason,
    needsAutoplay: false,
    prefetch: null,
    ...(uid === room.hostUid && room.volume !== previous?.volume ? { volume: room.volume, muted: room.volume === 0 } : {}),
    ...(restart ? { restartToken: s.restartToken + 1, position: time, seekTo: null } : {}),
    ...(!restart && seek ? { position: time, seekTo: time } : {}),
  });
}

function apply(snapshot: JamSnapshot) {
  const room = snapshot.jam;
  if (!room || room.id !== roomId) return;
  const previous = useJam.getState().room;
  if (previous && previous.version > room.version) return;
  if (previous?.version === room.version) {
    if (snapshot.serverTime < lastSnapshotTime) return;
    lastSnapshotTime = snapshot.serverTime;
    if (room.members.length !== previous.members.length || room.members.some((member, index) => member.uid !== previous.members[index].uid)) {
      useJam.setState({ room: { ...previous, members: room.members } });
    }
    return;
  }
  lastSnapshotTime = snapshot.serverTime;
  if (!previous) {
    setJamControls((action) => {
      const current = useJam.getState().room;
      if (!current) return;
      const playback = current.playback;
      if (action.type === "playing" || action.type === "seek" || action.type === "next" || action.type === "prev" || action.type === "advance") {
        void sendJamAction({ ...action, sequence: playback.sequence });
      } else {
        void sendJamAction(action);
      }
    });
  }
  useJam.setState({ room });
  syncPlayer(room, previous);
  scheduleAdvance(room);
}

function scheduleAdvance(room: Jam) {
  clearTimeout(advanceTimer);
  const { playback } = room;
  if (!playback.playing || !playback.track) return;
  const remain = playback.track.durationMs - jamPosition(playback, serverNow());
  const advance = () => {
    if (useJam.getState().room?.playback !== playback) return;
    void sendJamAction({ type: "advance", sequence: playback.sequence }).then((next) => {
      if (useJam.getState().room?.playback === playback && (!next || next.jam?.version === room.version)) advanceTimer = setTimeout(advance, next ? 400 : 2000);
    });
  };
  // The host usually advances first. A guest can carry on if the host's tab sleeps.
  const host = room.hostUid === useJam.getState().uid;
  advanceTimer = setTimeout(advance, remain + (host ? 70 : 750));
}

export function enableJamAudio() {
  const { room } = useJam.getState();
  useJam.setState({ blocked: false, mode: "remote" });
  saveRoom();
  if (room) syncPlayer(room, room, true);
}

/** A browser audio policy can block one device while the rest of the Jam keeps playing. */
export function blockJamAudio() {
  useJam.setState({ blocked: true, open: true });
  usePlayer.setState({ buffering: false });
}

export function setJamMode(mode: Mode) {
  const { room, uid } = useJam.getState();
  if (!room || uid === room.hostUid) return;
  useJam.setState({ mode });
  saveRoom();
  syncPlayer(room, room, true);
}

function saveRoom() {
  const { uid, mode } = useJam.getState();
  if (!uid) return;
  try {
    if (roomId) sessionStorage.setItem(storageKey(uid), JSON.stringify({ id: roomId, mode }));
    else sessionStorage.removeItem(storageKey(uid));
  } catch {
    // The room can still run without browser storage.
  }
}

function resetRoom(forget = true) {
  ++generation;
  entering = false;
  commands = Promise.resolve();
  listening?.controller.abort();
  listening = null;
  roomId = null;
  clockRtt = Infinity;
  offset = 0;
  lastSnapshotTime = 0;
  clearTimeout(advanceTimer);
  clearTimeout(volumeTimer);
  if (forget) saveRoom();
  setJamControls(null);
  if (usePlayer.getState().context?.type === "jam") usePlayer.getState().stop();
  useJam.setState({ room: null, blocked: false, mode: "remote", connection: "idle", open: false });
}

/** Detach playback and cancel pending work when the authenticated account changes. */
export function resetJamSession() {
  resetRoom();
  useJam.setState({ uid: null });
}

function sampleClock(serverTime: number, sent: number) {
  const received = now();
  const rtt = received - sent;
  if (rtt < clockRtt || received - clockSampledAt > 120_000) {
    offset = serverTime - (sent + received) / 2;
    clockRtt = rtt;
    clockSampledAt = received;
  }
}

async function watch(id: string, connection: NonNullable<typeof listening>) {
  const { signal } = connection.controller;
  let delay = 250;
  while (!signal.aborted) {
    try {
      connection.token = await getToken();
      if (signal.aborted) return;
      const sent = now();
      const res = await fetch(`/api/jams/${id}/events?session=${connection.session}`, {
        headers: connection.token ? { Authorization: `Bearer ${connection.token}` } : undefined,
        signal: AbortSignal.any([signal, AbortSignal.timeout(65_000)]),
      });
      if (signal.aborted || roomId !== id) return;
      if (res.status === 404 || res.status === 401 || res.status === 403) {
        resetRoom();
        toast("You’re no longer in this Jam", "info");
        return;
      }
      if (!res.ok || !res.body) throw new Error("Jam connection interrupted");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let pending = "";
      let first = true;
      try {
        for (;;) {
          const { value, done } = await reader.read();
          if (done || signal.aborted) break;
          pending += decoder.decode(value, { stream: true });
          const lines = pending.split("\n");
          pending = lines.pop() ?? "";
          for (const line of lines) {
            const event = JSON.parse(line) as Partial<JamSnapshot> & { serverTime: number };
            if (first) {
              sampleClock(event.serverTime, sent);
              useJam.setState({ connection: "live" });
              delay = 250;
              first = false;
            }
            if (event.jam === undefined) continue;
            if (!event.jam) {
              resetRoom();
              toast("You’re no longer in this Jam", "info");
              return;
            }
            apply({ jam: event.jam, serverTime: event.serverTime });
          }
        }
      } finally {
        await reader.cancel().catch(() => {});
      }
      if (first) throw new Error("Jam connection interrupted");
    } catch {
      if (signal.aborted) return;
      useJam.setState({ connection: "reconnecting" });
      delay = Math.min(delay * 2, 5000);
    }
    if (!signal.aborted) await new Promise((resolve) => setTimeout(resolve, delay));
  }
}

function connect(id: string, mode: Mode, snapshot?: JamSnapshot) {
  listening?.controller.abort();
  listening = { controller: new AbortController(), session: crypto.randomUUID(), token: null };
  roomId = id;
  useJam.setState({ mode, connection: "connecting" });
  saveRoom();
  if (snapshot) apply(snapshot);
  void watch(id, listening);
}

export function connectSavedJam(uid: string) {
  resetRoom(false);
  useJam.setState({ uid });
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey(uid)) ?? "null") as { id: string; mode: Mode } | null;
    if (saved && /^[a-f0-9]{24}$/.test(saved.id)) connect(saved.id, saved.mode === "in-person" ? "in-person" : "remote");
  } catch {
    // No valid room to reconnect to.
  }
  const pagehide = () => {
    const active = listening;
    if (!roomId || !active?.token) return;
    void fetch(`/api/jams/${roomId}/events`, {
      method: "POST",
      headers: { Authorization: `Bearer ${active.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ session: active.session }),
      keepalive: true,
    }).catch(() => {});
    active.controller.abort();
  };
  const pageshow = (event: PageTransitionEvent) => {
    if (event.persisted && roomId) connect(roomId, useJam.getState().mode);
  };
  window.addEventListener("pagehide", pagehide);
  window.addEventListener("pageshow", pageshow);
  return () => {
    window.removeEventListener("pagehide", pagehide);
    window.removeEventListener("pageshow", pageshow);
    resetRoom(false);
    useJam.setState({ uid: null });
  };
}

function prepareToEnter() {
  const { room } = useJam.getState();
  if (room) throw new Error("Leave your current Jam first");
  if (roomId) resetRoom();
}

async function enter(load: () => Promise<JamSnapshot | null>, mode: Mode) {
  const { uid } = useJam.getState();
  if (!uid) throw new Error("Your Jam session is still loading. Try again in a moment.");
  if (entering) throw new Error("Pepper is already opening a Jam");
  prepareToEnter();
  entering = true;
  const session = generation;
  try {
    const sent = now();
    const snapshot = await load();
    if (!snapshot?.jam) throw new Error("This Jam has ended");
    if (session !== generation || uid !== useJam.getState().uid) return;
    sampleClock(snapshot.serverTime, sent);
    connect(snapshot.jam.id, mode, snapshot);
    setJamOpen(true);
  } finally {
    if (session === generation) entering = false;
  }
}

export function startListeningJam(ids?: string[]) {
  const s = usePlayer.getState();
  const track = ids ? ids[0] ?? null : s.currentId;
  const queue = ids ? ids.slice(1) : [
    ...s.upNext.map((item) => item.id),
    ...s.order.slice(s.pos + 1),
    ...(s.prefetch?.after === s.currentId && s.autoplay ? s.prefetch.ids : []),
  ];
  const body = {
    track, queue: queue.slice(0, 2000), positionMs: ids ? 0 : s.position, playing: ids ? Boolean(track) : s.playing,
    volume: s.muted ? 0 : s.volume, repeat: s.repeat, shuffle: ids ? false : s.shuffle,
  };
  return enter(() => api<JamSnapshot>("/api/jams", { body, signal: AbortSignal.timeout(10_000) }), "remote");
}

export function joinListeningJam(id: string, mode: Mode) {
  if (useJam.getState().room?.id === id) {
    setJamMode(mode);
    setJamOpen(true);
    return Promise.resolve();
  }
  return enter(() => api<JamSnapshot>(`/api/jams/${id}`, { body: { type: "join" }, signal: AbortSignal.timeout(10_000) }), mode);
}

export async function requestListeningJam(toUid: string) {
  const room = useJam.getState().room;
  if (!room && roomId) resetRoom();
  const trackId = usePlayer.getState().currentId;
  const body = room ? { toUid, jamId: room.id } : { toUid, ...(trackId ? { trackId } : {}) };
  try {
    return await api<{ request: JamRequest }>("/api/jam-requests", { body });
  } catch (error) {
    if (room && roomId === room.id && jamInactive(error)) resetRoom();
    throw error;
  }
}

export async function respondToJamRequest(id: string, action: "accept" | "decline") {
  const respond = () => api<{ request: JamRequest; snapshot: JamSnapshot | null }>(`/api/jam-requests/${id}`, {
    method: "PATCH", body: { action }, signal: AbortSignal.timeout(10_000),
  });
  if (action === "decline") await respond();
  else await enter(async () => {
    const { request, snapshot } = await respond();
    if (snapshot?.jam || request.status !== "accepted" || !request.jamId) return snapshot;
    return api<JamSnapshot>(`/api/jams/${request.jamId}`, { body: { type: "join" }, signal: AbortSignal.timeout(10_000) });
  }, "remote");
}

function jamInactive(error: unknown) {
  return error instanceof ApiError && (error.data as { code?: string } | undefined)?.code === "jam_inactive";
}

export function sendJamAction(action: JamAction): Promise<JamSnapshot | undefined> {
  const id = roomId;
  const session = generation;
  if (!id) return Promise.resolve(undefined);
  if (action.type === "leave" && !useJam.getState().room) {
    resetRoom();
    return Promise.resolve(undefined);
  }
  const run = async () => {
    if (roomId !== id || generation !== session) return undefined;
    const sent = now();
    try {
      const snapshot = await api<JamSnapshot>(`/api/jams/${id}`, { body: action, signal: AbortSignal.timeout(8_000) });
      if (roomId !== id || generation !== session) return undefined;
      sampleClock(snapshot.serverTime, sent);
      if (!snapshot.jam) resetRoom();
      else apply(snapshot);
      return snapshot;
    } catch (err) {
      if (roomId !== id || generation !== session) return undefined;
      const inactive = jamInactive(err);
      if (inactive || action.type === "leave") resetRoom();
      if (action.type === "leave" && !inactive) toast("You left on this device. The Jam will update when your connection expires.", "warning");
      else if (action.type !== "advance" && !inactive) toast((err as Error).message, "error");
      return undefined;
    }
  };
  if (action.type === "leave") return run();
  const next = commands.then(run);
  commands = next.then(() => {});
  return next;
}

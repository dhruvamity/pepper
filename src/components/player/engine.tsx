"use client";

/**
 * The one <audio> element behind the whole app. It survives client-side navigation (it lives in
 * the app shell), streams from signed R2/B2 URLs, wires up lock-screen / media-key controls via
 * the Media Session API, keeps autoplay going with radio recommendations, and reports listening
 * analytics (actual seconds listened, skip/complete, session transitions) back to the server.
 *
 * There are really two elements, the audible one and a standby. The standby preloads the next song,
 * crossfades into it, and takes over on a skip. The outgoing element is paused but stays loaded
 * until the next song plays: a page with no loaded media loses its media notification.
 */
import { useEffect, useRef } from "react";
import { ApiError, api, getToken } from "@/lib/client/api";
import { useCatalog } from "@/lib/client/catalog";
import { blockJamAudio, inJam, jamAudioEnabled, jamPlaybackPosition, useJam } from "@/lib/client/jam";
import { bindShortcuts } from "@/lib/client/player/shortcuts";
import { nextTrackId, usePlayer } from "@/lib/client/player/store";
import { toast } from "@/lib/client/toast";
import { bindControls, canSetVolume, clearSession, describePosition, describeState, describeTrack, isApple } from "@/lib/client/player/media-session";
import type { CatalogTrack, PlayEndReason, PlayReport } from "@/lib/types";
import { tuneParams } from "@/lib/recs/tune";
import { savedTune, tuneKey } from "@/lib/client/tune";
import { rememberCover } from "@/lib/client/last-cover";

interface ActivePlay {
  trackId: string;
  startedAt: number;
  listenedMs: number;
  lastTime: number;
  durationMs: number;
  source: PlayReport["source"];
  prevTrackId?: string;
  reported: boolean;
}

const SESSION_GAP = 30 * 60 * 1000;
const PENDING_KEY = "pepper.pendingPlay";
const urlCache = new Map<string, { url: string; expiresAt: number }>();

export async function streamUrl(trackId: string, force = false): Promise<string> {
  const hit = urlCache.get(trackId);
  if (!force && hit && hit.expiresAt - Date.now() > 10 * 60 * 1000) return hit.url;
  const ask = () => api<{ url: string; expiresAt: number }>(`/api/tracks/${trackId}/stream`, { signal: AbortSignal.timeout(12_000) });
  // On a weak signal a request can hang without failing: give up on it and ask once more.
  const res = await ask().catch((e) => {
    if (e instanceof ApiError || !navigator.onLine) throw e;
    return ask();
  });
  urlCache.set(trackId, res);
  return res.url;
}

let audioEl: HTMLAudioElement | null = null;
let standbyEl: HTMLAudioElement | null = null;
let unlocked = false;

/** Give the standby element this long to register with the browser before the old one lets go. */
const RELEASE_AFTER = 400;
/**
 * Songs hand over this long (seconds) before they end. Chromium ends the media session the moment
 * its only element does, and a next song that is ready covers the last instant of this one.
 */
const END_LEAD = 0.12;
const hasSong = (el: HTMLAudioElement) => Boolean(el.src) && !el.src.startsWith("blob:");

function silentWavUrl(): string {
  const buf = new Uint8Array(46);
  const v = new DataView(buf.buffer);
  const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF");
  v.setUint32(4, 38, true);
  w(8, "WAVE");
  w(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true);
  v.setUint32(28, 8000, true);
  v.setUint16(32, 1, true);
  v.setUint16(34, 8, true);
  w(36, "data");
  v.setUint32(40, 2, true);
  buf[44] = 128;
  buf[45] = 128;
  return URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
}

/** iOS needs one play() inside a user gesture before programmatic playback works. */
function unlockAudio() {
  if (unlocked || !audioEl) return;
  unlocked = true;
  // load() inside the gesture is enough to let the standby element start on its own later.
  if (standbyEl && !standbyEl.src) standbyEl.load();
  if (audioEl.src) return;
  const a = audioEl;
  const silent = silentWavUrl();
  a.src = silent;
  a.play().then(
    () => { if (a.src === silent) a.pause(); },
    () => { unlocked = false; },
  ).finally(() => URL.revokeObjectURL(silent));
}

/** Call from the user's click when a browser requires a direct audio gesture. */
export function resumeJamAudio() {
  const audio = audioEl;
  if (!audio || !jamAudioEnabled()) return;
  const player = usePlayer.getState();
  if (!audio.src || audio.error) {
    if (player.currentId) usePlayer.setState({ restartToken: player.restartToken + 1 });
    return;
  }
  if (!player.playing || audio.src.startsWith("blob:")) return;
  void audio.play().catch((error: DOMException) => {
    if (error.name === "NotAllowedError" && inJam()) blockJamAudio();
  });
}

function sourceOf(): PlayReport["source"] {
  const s = usePlayer.getState();
  if (s.currentFrom === "queue") return { type: "queue" };
  return s.context ? { type: s.context.type, id: s.context.id } : { type: "other" };
}

function reasonFor(action: string, play: ActivePlay): PlayEndReason {
  if (action === "ended") return "ended";
  if (action === "next") return play.listenedMs >= play.durationMs - 3000 ? "ended" : "skip";
  if (action === "prev") return "prev";
  return "switch";
}

export function PlayerEngine() {
  const { catalog, refresh } = useCatalog();
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const preloadRef = useRef<HTMLAudioElement | null>(null);
  const playRef = useRef<ActivePlay | null>(null);
  // played: every song this session; kept: songs the listener let play; skipped: early skips.
  const sessionRef = useRef({ id: "", lastActivity: 0, lastStreamed: undefined as string | undefined, played: [] as string[], kept: [] as string[], skipped: [] as string[] });
  const tokenRef = useRef<string | null>(null);
  const loadSeq = useRef(0);
  const loadedId = useRef<string | null>(null);
  const loadedRestart = useRef(-1);
  const catalogRef = useRef(catalog);
  useEffect(() => {
    catalogRef.current = catalog;
  }, [catalog]);

  const track = (id: string | null): CatalogTrack | undefined => (id ? catalogRef.current?.byId.get(id) : undefined);

  // ---------------------------------------------------------------- analytics helpers
  const sendReport = (play: ActivePlay, endReason: PlayEndReason, beacon = false) => {
    if (play.reported) return;
    play.reported = true;
    try {
      localStorage.removeItem(PENDING_KEY);
    } catch {
      /* ignore */
    }
    // Ignore tracks that never really started (restored session, instant switch while buffering).
    if (play.listenedMs < (endReason === "skip" ? 300 : 1000)) return;
    const report: PlayReport = {
      trackId: play.trackId,
      startedAt: play.startedAt,
      listenedMs: Math.round(play.listenedMs),
      durationMs: play.durationMs,
      endReason,
      source: play.source,
      prevTrackId: play.prevTrackId,
      sessionId: sessionRef.current.id,
      shuffle: usePlayer.getState().shuffle,
      device: window.matchMedia("(max-width: 767px)").matches ? "mobile" : "desktop",
      tz: new Date().getTimezoneOffset(),
    };
    if (play.listenedMs >= Math.min(30_000, play.durationMs * 0.5)) sessionRef.current.lastStreamed = play.trackId;
    if (beacon && navigator.sendBeacon) {
      navigator.sendBeacon("/api/events/play", new Blob([JSON.stringify({ token: tokenRef.current, events: [report] })], { type: "text/plain" }));
    } else {
      api("/api/events/play", { body: { events: [report] }, keepalive: true }).catch(() => {
        /* analytics are best-effort */
      });
    }
  };

  // ---------------------------------------------------------------- autoplay requests
  /** Songs that fit this session: what the listener let play, minus what they skipped. */
  const fetchAutoplay = (includeCurrent: boolean): Promise<string[]> => {
    const s = usePlayer.getState();
    const sess = sessionRef.current;
    const recent = [...new Set([...(includeCurrent && s.currentId ? [s.currentId] : []), ...[...sess.kept].reverse()])].slice(0, 6);
    const skipped = [...sess.skipped].reverse().slice(0, 6);
    const anchor = s.context?.type === "autoplay" && s.autoplayAnchor.length ? s.autoplayAnchor : s.order.slice(Math.max(0, s.pos - 9), s.pos + 1);
    // Played songs and the current one are out; upcoming autoplay songs stay in, so a re-plan can re-rank them.
    const exclude = [...new Set([...sess.played, ...s.order.slice(Math.max(0, s.pos - 299), s.pos + 1), ...s.upNext.map((q) => q.id)])].slice(-400);
    const tune = savedTune(s.context?.type === "autoplay" ? s.autoplayOrigin : tuneKey(s.context));
    const q = new URLSearchParams({ mode: "autoplay", limit: "25", seeds: recent.join(","), skipped: skipped.join(","), anchor: anchor.join(","), exclude: exclude.join(","), ...tuneParams(tune) });
    return api<{ items: { id: string }[] }>(`/api/radio?${q}`).then((r) => r.items.map((i) => i.id));
  };

  // After an early skip in autoplay, swap the upcoming autoplay songs for ones that avoid it.
  const replanSeq = useRef(0);
  const replanSoon = () => {
    const seq = ++replanSeq.current;
    const restart = usePlayer.getState().restartToken;
    setTimeout(() => {
      const s = usePlayer.getState();
      if (seq !== replanSeq.current || s.restartToken !== restart || s.context?.type !== "autoplay" || !s.autoplay) return;
      fetchAutoplay(false)
        .then((ids) => {
          if (seq !== replanSeq.current || usePlayer.getState().restartToken !== restart) return;
          const cur = usePlayer.getState().currentId;
          usePlayer.getState().replaceUpcoming(ids.filter((id) => id !== cur));
        })
        .catch(() => {});
    }, 0);
  };

  /** Remember how the listener reacted to a song: early skips steer autoplay away from it. */
  const noteOutcome = (p: ActivePlay, reason: PlayEndReason) => {
    const sess = sessionRef.current;
    const push = (list: string[]) => [...list.filter((x) => x !== p.trackId).slice(-49), p.trackId];
    if (reason === "skip" && p.listenedMs < Math.min(30_000, p.durationMs * 0.4)) {
      sess.skipped = push(sess.skipped);
      sess.kept = sess.kept.filter((x) => x !== p.trackId);
      // Skipped an autoplay song, or the song autoplay was just started from: re-plan what's next.
      if (p.source.type === "autoplay" || usePlayer.getState().context?.type === "autoplay") replanSoon();
    } else if (reason === "ended" || p.listenedMs >= Math.min(60_000, p.durationMs * 0.5)) {
      sess.kept = push(sess.kept);
    }
  };

  const finishCurrent = (reason: PlayEndReason, beacon = false) => {
    const p = playRef.current;
    if (!p || p.reported) return;
    noteOutcome(p, reason);
    sendReport(p, reason, beacon);
  };

  const startPlay = (id: string) => {
    const now = Date.now();
    const sess = sessionRef.current;
    if (!sess.id || now - sess.lastActivity > SESSION_GAP) {
      sess.id = `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      sess.lastStreamed = undefined;
      sess.played = [];
      sess.kept = [];
      sess.skipped = [];
    }
    sess.lastActivity = now;
    sess.played = [...sess.played.slice(-199), id];
    const t = track(id);
    playRef.current = {
      trackId: id,
      startedAt: now,
      listenedMs: 0,
      lastTime: 0,
      durationMs: t?.durationMs ?? 0,
      source: sourceOf(),
      prevTrackId: sess.lastStreamed !== id ? sess.lastStreamed : undefined,
      reported: false,
    };
    getToken().then((tk) => (tokenRef.current = tk));
  };

  /** Start the analytics record for a song and tell the OS (lock screen, tab title) what plays. */
  const announce = (id: string) => {
    const t = track(id);
    startPlay(id);
    if (!t) return;
    document.title = `${t.title} · ${t.artists.map((a) => a.name).join(", ")}`;
    describeTrack(t);
    const s = usePlayer.getState();
    describePosition(t.durationMs / 1000, (s.seekTo ?? s.position) / 1000, s.speed);
  };
  const syncPosition = () => {
    const audio = audioRef.current;
    if (audio && loadedId.current) describePosition(audio.duration, audio.currentTime, audio.playbackRate);
  };

  // ---------------------------------------------------------------- handing over between songs
  const swapRef = useRef<(next: HTMLAudioElement) => void>(() => {});
  /** The song the standby element is preloading. */
  const preloadedFor = useRef<string | null>(null);
  /** Elements that have played their current song, so the OS may be showing them. */
  const startedRef = useRef(new WeakSet<HTMLAudioElement>());
  /** The standby element still holds the previous song, to keep the media notification up. */
  const heldRef = useRef(false);
  const releaseTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const setSource = (el: HTMLAudioElement, url: string) => {
    startedRef.current.delete(el);
    el.src = url;
    el.playbackRate = usePlayer.getState().speed; // a new source resets the rate
  };
  const unload = (el: HTMLAudioElement) => {
    startedRef.current.delete(el);
    el.pause();
    el.removeAttribute("src");
    el.load();
  };
  /** The next song is playing (or nothing is): let go of the previous one. */
  const releaseHeld = () => {
    clearTimeout(releaseTimer.current);
    if (!heldRef.current) return;
    heldRef.current = false;
    const held = preloadRef.current;
    if (!held) return;
    unload(held);
    held.muted = true;
  };

  /**
   * Quiet the current song and return the element the next one should load into. A song that has
   * played stays loaded on the standby element until `releaseHeld`. Safari ties both Now Playing and
   * the permission to play to one element, so there the same element keeps its old song until it is
   * given the new one.
   */
  const handOver = (id: string): HTMLAudioElement => {
    const current = audioRef.current!;
    const standby = preloadRef.current!;
    const preloaded = !heldRef.current && preloadedFor.current === id && hasSong(standby);
    const started = hasSong(current) && startedRef.current.has(current);
    preloadedFor.current = null;
    if (isApple() || (!started && !preloaded)) {
      current.pause();
      return current;
    }
    // Skipping again before the last hand-over settled: that older song goes first.
    if (started) releaseHeld();
    // A song at its very end may finish under the start of one that is ready.
    const overlap = started && preloaded && standby.readyState >= 3 && usePlayer.getState().lastAction === "ended" && current.duration - current.currentTime < END_LEAD * 2;
    if (!overlap) current.pause();
    swapRef.current(standby);
    if (started) heldRef.current = true;
    else unload(current);
    return standby;
  };

  // ---------------------------------------------------------------- preload the next track
  const prefetchedFor = useRef<string | null>(null);
  const signedFor = useRef<string | null>(null);
  const fullyBuffered = () => {
    const a = audioRef.current;
    return Boolean(a && a.buffered.length && a.buffered.end(a.buffered.length - 1) >= a.duration - 0.5);
  };
  const maybePreloadNext = (posMs: number, durMs?: number) => {
    if (!durMs) return;
    const s = usePlayer.getState();
    const prefetched = s.prefetch?.after === s.currentId ? s.prefetch.ids[0] : undefined;
    const nextId = s.upNext[0]?.id ?? s.order[s.pos + 1] ?? prefetched;
    // Nothing after this song (the end of an album, or a song played on its own from search):
    // ask for autoplay songs a few seconds in, so the queue shows what's next and it starts on time.
    if (nextId && signedFor.current !== nextId) {
      // Its signed URL right away, so a skip never waits for our server as well as the bucket.
      signedFor.current = nextId;
      streamUrl(nextId).catch(() => {});
    }
    // The audio itself once this song has fully arrived, or from 60% on.
    if (posMs < (nextId ? (posMs > 5000 && fullyBuffered() ? 0 : durMs * 0.6) : Math.min(durMs * 0.6, 5000))) return;
    if (!nextId) {
      if (!inJam() && s.autoplay && s.repeat === "off" && s.currentId && prefetchedFor.current !== s.currentId) {
        const after = s.currentId;
        const restart = s.restartToken;
        prefetchedFor.current = after;
        fetchAutoplay(true)
          .then((ids) => {
            if (!inJam() && usePlayer.getState().currentId === after && usePlayer.getState().restartToken === restart && ids.length) usePlayer.setState({ prefetch: { after, ids } });
          })
          .catch(() => {
            prefetchedFor.current = null;
          });
      }
      return;
    }
    if (preloadedFor.current === nextId || fadeRef.current || heldRef.current) return;
    preloadedFor.current = nextId;
    streamUrl(nextId)
      .then((url) => {
        if (preloadedFor.current === nextId && !heldRef.current && preloadRef.current && navigator.onLine) setSource(preloadRef.current, url);
      })
      .catch(() => {
        // Try again in a while, not on every tick.
        setTimeout(() => {
          if (preloadedFor.current === nextId && preloadRef.current && !hasSong(preloadRef.current)) preloadedFor.current = null;
        }, 15_000);
      });
  };

  // ---------------------------------------------------------------- crossfade & loudness
  /** A fade in progress: the standby element already plays `id`, and the store should adopt it. */
  const fadeRef = useRef<{ id: string; el: HTMLAudioElement; timer: ReturnType<typeof setInterval> } | null>(null);

  /** Volume for a song: the listener's volume, reduced for songs louder than -14 dBFS when normalising. */
  const effectiveVolume = (id: string | null) => {
    const s = usePlayer.getState();
    const loudness = s.normalize ? track(id)?.features?.loudness : undefined;
    const gain = typeof loudness === "number" ? Math.min(1, 10 ** ((-14 - loudness) / 20)) : 1;
    return s.volume * gain;
  };

  const cancelFade = () => {
    const fade = fadeRef.current;
    if (!fade) return;
    fadeRef.current = null;
    clearInterval(fade.timer);
    fade.el.pause();
    fade.el.muted = true;
    const audio = audioRef.current;
    if (audio) audio.volume = effectiveVolume(usePlayer.getState().currentId);
  };

  /** Near the end of a song, start the preloaded next one on the standby element and blend the two. */
  const maybeStartFade = (posMs: number, durMs: number) => {
    const s = usePlayer.getState();
    const standby = preloadRef.current;
    const audio = audioRef.current;
    if (fadeRef.current || heldRef.current || !audio || !standby || s.crossfade <= 0 || !canSetVolume() || inJam() || s.repeat === "one" || s.sleepAfterTrack) return;
    const fadeMs = Math.min(s.crossfade * 1000, durMs / 2);
    const remaining = durMs - posMs;
    if (remaining > fadeMs || remaining < 400) return;
    const nextId = nextTrackId(s);
    if (!nextId || preloadedFor.current !== nextId || !standby.src || standby.readyState < 2) return;
    // The overlap is measured in song time; at 2× it passes twice as fast on the clock.
    const wallMs = fadeMs / s.speed;
    standby.currentTime = 0;
    standby.playbackRate = s.speed;
    standby.volume = 0;
    standby.muted = s.muted;
    const target = effectiveVolume(nextId);
    const from = audio.volume;
    const started = performance.now();
    standby.play().then(
      () => {
        if (fadeRef.current || preloadedFor.current !== nextId) {
          standby.pause();
          return;
        }
        const step = () => {
          const fade = fadeRef.current;
          if (!fade) return;
          const t = Math.min(1, (performance.now() - started) / wallMs);
          // Equal-power curves keep the overall level steady through the overlap.
          standby.volume = target * Math.sin((t * Math.PI) / 2);
          if (audioRef.current !== standby) audioRef.current!.volume = from * Math.cos((t * Math.PI) / 2);
          if (t >= 1) clearInterval(fade.timer);
        };
        // Not an animation frame: those stop when the tab is hidden or the phone is locked.
        fadeRef.current = { id: nextId, el: standby, timer: setInterval(step, 40) };
      },
      () => {
        // Autoplay policy refused the second element: fall back to the plain handoff.
        standby.muted = true;
      },
    );
  };

  /** The store moved on to the song a crossfade already plays: make that element the audible one. */
  const adoptFade = (id: string, wanted: boolean) => {
    const fade = fadeRef.current;
    if (!fade || fade.id !== id || !wanted || inJam()) return false;
    const s = usePlayer.getState();
    fadeRef.current = null;
    clearInterval(fade.timer);
    preloadedFor.current = null;
    const old = audioRef.current!;
    swapRef.current(fade.el);
    unload(old);
    old.muted = true;
    loadedId.current = id;
    loadedRestart.current = s.restartToken;
    announce(id);
    if (playRef.current) playRef.current.lastTime = fade.el.currentTime;
    fade.el.volume = effectiveVolume(id);
    fade.el.muted = s.muted;
    syncPosition();
    usePlayer.getState().setBuffering(false);
    if (s.seekTo !== null) usePlayer.setState({ seekTo: null });
    return true;
  };

  // ---------------------------------------------------------------- setup
  useEffect(() => {
    usePlayer.persist.rehydrate();
    usePlayer.setState({ playing: false, needsAutoplay: false, view: "none" });
    // `audio` is whichever element is currently audible. A crossfade starts the next song on the
    // standby element and then swaps the two, so every handler reads this binding, never a copy.
    let audio = new Audio();
    audio.preload = "auto";
    audioRef.current = audio;
    audioEl = audio;
    preloadRef.current = new Audio();
    preloadRef.current.preload = "auto";
    preloadRef.current.muted = true;
    standbyEl = preloadRef.current;
    swapRef.current = (next) => {
      const old = audio;
      audio = next;
      audioRef.current = next;
      audioEl = next;
      preloadRef.current = old;
      standbyEl = old;
    };

    // Resend a play that was interrupted by the tab being killed.
    try {
      const pending = localStorage.getItem(PENDING_KEY);
      if (pending) {
        localStorage.removeItem(PENDING_KEY);
        const p = JSON.parse(pending) as ActivePlay;
        if (p.listenedMs > 1000) api("/api/events/play", { body: { events: [{ ...p, endReason: "unload", sessionId: "restored" }] } }).catch(() => {});
      }
    } catch {
      /* ignore */
    }

    let lastTick = 0;
    let lastSave = 0;
    const alignJam = () => {
      const position = jamPlaybackPosition();
      if (position === null || !isLoaded() || !audio.readyState || audio.seeking) return;
      if (Math.abs(audio.currentTime * 1000 - position) > 500) audio.currentTime = position / 1000;
    };
    // Media events queued by a previous source must not change the new selection.
    const isLoaded = () => {
      const s = usePlayer.getState();
      return loadedId.current === s.currentId && loadedRestart.current === s.restartToken
        && Boolean(audio.src) && audio.currentSrc === audio.src && !audio.src.startsWith("blob:");
    };
    const onTime = () => {
      if (!isLoaded()) return;
      scheduleEnd();
      const t = audio.currentTime;
      const p = playRef.current;
      if (p && !audio.paused) {
        const delta = t - p.lastTime;
        if (delta > 0 && delta < 2.5) {
          if (p.listenedMs === 0) p.startedAt = Date.now() - delta * 1000; // actual start, not load time
          p.listenedMs += delta * 1000; // seeks are ignored
          failures = 0;
        }
        p.lastTime = t;
        sessionRef.current.lastActivity = Date.now();
        if (Date.now() - lastSave > 10_000) {
          lastSave = Date.now();
          try {
            localStorage.setItem(PENDING_KEY, JSON.stringify({ ...p, source: p.source }));
          } catch {
            /* ignore */
          }
        }
      }
      const now = performance.now();
      if (now - lastTick > 250) {
        lastTick = now;
        const d = Number.isFinite(audio.duration) ? audio.duration * 1000 : undefined;
        usePlayer.getState().setProgress(t * 1000, d);
        alignJam();
        maybePreloadNext(t * 1000, d);
        const s = usePlayer.getState();
        if (s.sleepAt !== null && Date.now() >= s.sleepAt && !inJam()) {
          s.finishSleep();
          s.setPlaying(false);
          toast("Sleep timer: paused");
        } else if (d && !audio.paused) maybeStartFade(t * 1000, d);
      }
    };
    const onSeeked = () => {
      if (!isLoaded()) return;
      if (playRef.current) playRef.current.lastTime = audio.currentTime;
      syncPosition();
    };
    const onMetadata = () => {
      alignJam();
      if (isLoaded()) syncPosition();
    };
    const finishSong = () => {
      finishCurrent("ended");
      const s = usePlayer.getState();
      if (inJam()) return; // The room advances against the server clock.
      const repeatOne = s.repeat === "one" && !s.sleepAfterTrack && s.currentId;
      s.ended();
      if (repeatOne) startPlay(s.currentId!);
    };
    const onEnded = () => {
      if (isLoaded() && audio.ended) finishSong();
    };
    let endTimer: ReturnType<typeof setTimeout> | undefined;
    /** In the last moments of a song, finish it just before the element itself ends. */
    const scheduleEnd = () => {
      clearTimeout(endTimer);
      const left = audio.duration - audio.currentTime;
      if (inJam() || audio.paused || !(audio.duration > 5) || !(left < 0.8)) return;
      const seq = loadSeq.current;
      endTimer = setTimeout(() => {
        if (seq !== loadSeq.current || !isLoaded() || audio.paused || audio.ended || audio.seeking || inJam()) return;
        if (audio.duration - audio.currentTime <= END_LEAD * 2) finishSong();
      }, Math.max(0, ((left - END_LEAD) * 1000) / (audio.playbackRate || 1)));
    };
    const onWaiting = () => { if (isLoaded()) usePlayer.getState().setBuffering(true); };
    const onPlaying = () => {
      if (!isLoaded()) return;
      usePlayer.getState().setBuffering(false);
      syncPosition();
      if (!heldRef.current) return;
      clearTimeout(releaseTimer.current);
      releaseTimer.current = setTimeout(releaseHeld, RELEASE_AFTER);
    };
    const onPause = () => {
      if (isLoaded()) syncPosition();
      // OS-level pause (headphones unplugged, lock screen…)
      if (!inJam() && isLoaded() && audio.paused && usePlayer.getState().playing && !usePlayer.getState().needsAutoplay && !audio.ended) usePlayer.getState().setPlaying(false);
    };
    const onPlay = () => {
      if (!inJam() && isLoaded() && !audio.paused && !usePlayer.getState().playing) usePlayer.getState().setPlaying(true);
    };
    let retried = { id: "", at: 0 };
    let failures = 0;
    let waitingOnline = false;
    const onOnline = () => {
      if (!waitingOnline) return;
      waitingOnline = false;
      retried = { id: "", at: 0 };
      if (audio.error) void onError();
    };
    window.addEventListener("online", onOnline);
    const onError = async () => {
      const id = usePlayer.getState().currentId;
      if (!id || !isLoaded()) return;
      if (!navigator.onLine) {
        // A lost connection isn't a broken song: hold the place instead of skipping through the queue.
        waitingOnline = true;
        usePlayer.getState().setBuffering(true);
        return;
      }
      // A second failure soon after the first means the song itself is the problem.
      if (retried.id === id && Date.now() - retried.at < 60_000) {
        if (inJam()) {
          blockJamAudio();
          toast("This device couldn't load the Jam audio", "error");
          return;
        }
        if (++failures >= 3) {
          // Not one bad file: stop rather than run through the whole queue.
          failures = 0;
          toast("Several songs in a row couldn't play. Try again in a moment.", "error");
          usePlayer.getState().setPlaying(false);
          return;
        }
        toast("Couldn't play this song — skipping", "error");
        usePlayer.getState().next();
        return;
      }
      retried = { id, at: Date.now() };
      const at = audio.currentTime || usePlayer.getState().position / 1000;
      const seq = loadSeq.current;
      try {
        const url = await streamUrl(id, true);
        if (seq !== loadSeq.current) return;
        setSource(audio, url);
        audio.currentTime = at;
        if (usePlayer.getState().playing && jamAudioEnabled()) await audio.play();
      } catch {
        toast("Playback error", "error");
      }
    };
    const handlers: [string, () => void | Promise<void>][] = [
      ["timeupdate", onTime],
      ["loadedmetadata", onMetadata],
      ["seeked", onSeeked],
      ["ended", onEnded],
      ["waiting", onWaiting],
      ["playing", onPlaying],
      ["pause", onPause],
      ["play", onPlay],
      ["ratechange", () => { if (isLoaded()) syncPosition(); }],
      ["error", onError],
    ];
    // Both elements get the same handlers; only events from the audible one count.
    const guarded = handlers.map(([name, fn]) => [name, (e: Event) => { if (e.target === audio) void fn(); }] as const);
    const elements = [audio, preloadRef.current];
    for (const el of elements) for (const [name, fn] of guarded) el.addEventListener(name, fn);
    const onStarted = (e: Event) => startedRef.current.add(e.target as HTMLAudioElement);
    for (const el of elements) el.addEventListener("playing", onStarted);

    const onGesture = () => unlockAudio();
    document.addEventListener("pointerdown", onGesture, { capture: true });
    document.addEventListener("keydown", onGesture, { capture: true });

    const onPageHide = () => finishCurrent("unload", true);
    window.addEventListener("pagehide", onPageHide);

    const unbindShortcuts = bindShortcuts(window);

    const player = usePlayer.getState;
    bindControls({
      play: () => player().setPlaying(true),
      pause: () => player().setPlaying(false),
      next: () => player().next(),
      prev: () => player().prev(),
      seekTo: (ms) => player().seek(ms),
      seekBy: (ms) => player().seek(Math.max(0, player().position + ms)),
    });

    return () => {
      // These are generation counters, deliberately invalidated at unmount.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      ++loadSeq.current;
      // eslint-disable-next-line react-hooks/exhaustive-deps
      ++replanSeq.current;
      loadedId.current = null;
      cancelFade();
      for (const el of elements) {
        el.pause();
        el.removeAttribute("src");
        el.load();
        for (const [name, fn] of guarded) el.removeEventListener(name, fn);
        el.removeEventListener("playing", onStarted);
      }
      heldRef.current = false;
      clearTimeout(releaseTimer.current);
      clearTimeout(endTimer);
      clearSession();
      unlocked = false;
      document.removeEventListener("pointerdown", onGesture, { capture: true });
      document.removeEventListener("keydown", onGesture, { capture: true });
      window.removeEventListener("pagehide", onPageHide);
      unbindShortcuts();
      window.removeEventListener("online", onOnline);
      audioEl = null;
      standbyEl = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---------------------------------------------------------------- load track on change
  const currentId = usePlayer((s) => s.currentId);
  const restartToken = usePlayer((s) => s.restartToken);
  const catalogReady = Boolean(catalog);
  const currentAvailable = Boolean(currentId && catalog?.byId.has(currentId));
  const listenHere = useJam((s) => !s.room || s.mode === "remote");
  useEffect(() => {
    if (catalogReady && currentId && !currentAvailable && inJam()) void refresh();
  }, [catalogReady, currentId, currentAvailable, refresh]);

  useEffect(() => {
    if (!audioRef.current || !catalogReady) return;
    const id = currentId;
    const seq = ++loadSeq.current;
    const s = usePlayer.getState();
    loadedId.current = null;
    prefetchedFor.current = null;

    if (playRef.current && !playRef.current.reported) finishCurrent(reasonFor(s.lastAction, playRef.current));
    // A crossfade already started this song on the standby element: adopt it instead of reloading.
    if (id && adoptFade(id, s.playing && listenHere)) return;
    cancelFade();
    if (!id || !listenHere) {
      releaseHeld();
      unload(audioRef.current);
      if (!id) clearSession();
      playRef.current = null;
      usePlayer.getState().setBuffering(false);
      return;
    }
    const t = track(id);
    if (!t) {
      audioRef.current.pause();
      // Remove deleted entries before advancing, including repeated/deleted songs.
      // A repeat-all queue containing only deleted tracks must terminate.
      if (!inJam()) {
        const exists = (id: string) => Boolean(catalogRef.current?.byId.has(id));
        const order = s.order.filter(exists);
        const pos = s.order.slice(0, s.pos + 1).filter(exists).length - 1;
        const upNext = s.upNext.filter((item) => exists(item.id));
        if (!order.length && !upNext.length) s.stop();
        else {
          usePlayer.setState({ order, base: s.base.filter(exists), pos, upNext });
          if (s.playing) usePlayer.getState().next();
        }
      }
      return;
    }
    const audio = handOver(id);
    audio.volume = effectiveVolume(id);
    audio.muted = s.muted;
    announce(id);
    usePlayer.getState().setBuffering(true);
    /** Start `el`, or the element that already has permission when the browser refuses the standby. */
    const start = async (el: HTMLAudioElement, at: number) => {
      try {
        await el.play();
      } catch (err) {
        const held = preloadRef.current;
        if ((err as DOMException).name !== "NotAllowedError" || !heldRef.current || !held || seq !== loadSeq.current) throw err;
        heldRef.current = false;
        const url = el.src;
        swapRef.current(held);
        unload(el);
        el.muted = true;
        setSource(held, url);
        held.volume = effectiveVolume(id);
        held.muted = usePlayer.getState().muted;
        if (at > 0) held.currentTime = at;
        await held.play();
      }
    };
    streamUrl(id)
      .then(async (url) => {
        if (seq !== loadSeq.current) return;
        // Already preloaded: keep what has arrived.
        if (audio.error || audio.src !== new URL(url, location.href).href) setSource(audio, url);
        loadedId.current = id;
        loadedRestart.current = s.restartToken;
        const latest = usePlayer.getState();
        const at = jamPlaybackPosition() ?? latest.seekTo ?? latest.position;
        if (latest.seekTo !== null) usePlayer.setState({ seekTo: null });
        if (at > 0 || audio.currentTime > 0) audio.currentTime = at / 1000;
        if (playRef.current) playRef.current.lastTime = at / 1000;
        if (usePlayer.getState().playing && jamAudioEnabled()) {
          try {
            await start(audio, at / 1000);
          } catch (err) {
            if (seq !== loadSeq.current) return;
            if ((err as DOMException).name === "NotAllowedError") {
              if (inJam()) blockJamAudio();
              else usePlayer.getState().setPlaying(false);
            }
          }
        } else usePlayer.getState().setBuffering(false);
      })
      .catch((err) => {
        if (seq !== loadSeq.current) return;
        if (!navigator.onLine) {
          // Keep the song selected and start it when the connection returns.
          window.addEventListener("online", () => {
            if (seq === loadSeq.current) usePlayer.setState({ restartToken: usePlayer.getState().restartToken + 1 });
          }, { once: true });
          return;
        }
        usePlayer.getState().setBuffering(false);
        toast(`Can't stream this song: ${(err as Error).message}`, "error");
        if (inJam()) blockJamAudio();
        else usePlayer.getState().setPlaying(false);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId, restartToken, catalogReady, currentAvailable, listenHere]);

  // ---------------------------------------------------------------- play / pause
  const playing = usePlayer((s) => s.playing);
  const jamAudio = useJam((s) => !s.room || (s.mode === "remote" && !s.blocked));
  const needsAutoplay = usePlayer((s) => s.needsAutoplay);
  const audible = playing && jamAudio && !needsAutoplay;
  // Still "playing" while the next song loads or autoplay looks for one, so the controls don't flicker.
  const sessionState = !currentId || !listenHere ? "none" : playing && jamAudio ? "playing" : "paused";
  useEffect(() => describeState(sessionState), [sessionState]);
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    const state = usePlayer.getState();
    if (!audio.src || audio.src.startsWith("blob:") || loadedId.current !== state.currentId || loadedRestart.current !== state.restartToken) {
      // A failed URL request can be retried with Play; pending loads start themselves.
      if (audible && state.currentId && !state.buffering && catalogReady) usePlayer.setState({ restartToken: state.restartToken + 1 });
      return;
    }
    if (audible && audio.paused) {
      // Resuming a song whose play was already reported (queue ended, then play pressed again).
      const id = usePlayer.getState().currentId;
      if (id && playRef.current?.reported) {
        startPlay(id);
        if (playRef.current) playRef.current.lastTime = audio.currentTime;
      }
      sessionRef.current.lastActivity = Date.now();
      const seq = loadSeq.current;
      audio.play().catch((err) => {
        if (seq !== loadSeq.current || (err as DOMException).name !== "NotAllowedError") return;
        if (inJam()) blockJamAudio();
        else usePlayer.getState().setPlaying(false);
      });
    } else if (!audible && !audio.paused) audio.pause();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [audible]);

  // ---------------------------------------------------------------- seek / volume
  const seekTo = usePlayer((s) => s.seekTo);
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || seekTo == null) return;
    if (loadedId.current !== usePlayer.getState().currentId || loadedRestart.current !== usePlayer.getState().restartToken) return;
    if (audio.src && !audio.src.startsWith("blob:")) {
      audio.currentTime = (jamPlaybackPosition() ?? seekTo) / 1000;
      if (playRef.current) playRef.current.lastTime = audio.currentTime;
      if (usePlayer.getState().playing && jamAudioEnabled() && audio.paused) audio.play().catch(() => {});
    }
    usePlayer.setState({ seekTo: null });
  }, [seekTo]);

  const volume = usePlayer((s) => s.volume);
  const muted = usePlayer((s) => s.muted);
  const normalize = usePlayer((s) => s.normalize);
  const speed = usePlayer((s) => s.speed);
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    // A running crossfade owns the volumes until the swap.
    if (!fadeRef.current) audio.volume = effectiveVolume(currentId);
    for (const el of [audio, preloadRef.current]) {
      if (!el) continue;
      // The standby is silent except while it fades in.
      if (el === audio || fadeRef.current) el.muted = muted;
      el.playbackRate = speed;
      el.defaultPlaybackRate = speed;
      el.preservesPitch = true;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [volume, muted, normalize, speed, currentId, catalogReady]);

  // The login screen takes its tint from the last cover played here.
  const playingId = usePlayer((s) => s.currentId);
  const coverColor = playingId ? catalog?.byId.get(playingId)?.cover?.color : undefined;
  useEffect(() => rememberCover(coverColor), [coverColor]);

  // ---------------------------------------------------------------- tuning
  // Moving the sliders re-plans what autoplay has lined up.
  const tuneRevision = usePlayer((s) => s.tuneRevision);
  useEffect(() => {
    if (!tuneRevision) return;
    prefetchedFor.current = null;
    if (usePlayer.getState().context?.type === "autoplay") replanSoon();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tuneRevision]);

  // ---------------------------------------------------------------- sleep timer
  // Playback progress ends the timer on time; this covers one that runs out while paused.
  const sleepAt = usePlayer((s) => s.sleepAt);
  useEffect(() => {
    if (sleepAt === null) return;
    const timer = setTimeout(() => {
      const s = usePlayer.getState();
      if (s.sleepAt === null || inJam()) return;
      s.finishSleep();
      if (s.playing) {
        s.setPlaying(false);
        toast("Sleep timer: paused");
      }
    }, Math.max(0, sleepAt - Date.now()) + 750);
    return () => clearTimeout(timer);
  }, [sleepAt]);

  // ---------------------------------------------------------------- autoplay radio
  useEffect(() => {
    if (!needsAutoplay || inJam()) return;
    let cancelled = false;
    const s = usePlayer.getState();
    // The current song is over (skipped or finished) even though no new song has started yet.
    if (playRef.current && !playRef.current.reported) finishCurrent(reasonFor(s.lastAction, playRef.current));
    fetchAutoplay(false)
      .then((ids) => {
        if (cancelled || inJam() || !usePlayer.getState().needsAutoplay || usePlayer.getState().restartToken !== s.restartToken) return;
        if (!ids.length) {
          usePlayer.setState({ needsAutoplay: false, playing: false });
          return;
        }
        usePlayer.getState().appendAutoplay(ids);
      })
      .catch(() => {
        if (!cancelled && !inJam() && usePlayer.getState().needsAutoplay && usePlayer.getState().restartToken === s.restartToken) usePlayer.setState({ needsAutoplay: false, playing: false });
      });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [needsAutoplay, restartToken]);

  return null;
}

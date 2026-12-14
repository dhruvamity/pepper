"use client";

import { useEffect } from "react";
import { publishesActivity } from "@/lib/activity";
import { useAuth } from "@/lib/client/auth";
import { api } from "@/lib/client/api";
import { useMe } from "@/lib/client/me";
import { usePlayer } from "@/lib/client/player/store";

/** Contacts can open library songs; Salt's soundscapes are not in the library, so they aren't announced. */
const LIBRARY_TRACK = /^t[a-f0-9]{15}$/;
/** Activity expires a minute after the last word of it. */
const HEARTBEAT = 40_000;

export function ListeningActivityPublisher() {
  const { status } = useAuth();
  const { data: me } = useMe();
  const uid = status === "signedIn" ? me?.user.uid : undefined;
  const enabled = Boolean(me?.user && publishesActivity(me.user));

  useEffect(() => {
    if (!uid || !enabled) return;
    let announced = false;
    const publish = (state = usePlayer.getState()) => {
      const trackId = state.currentId && LIBRARY_TRACK.test(state.currentId) ? state.currentId : null;
      if (!trackId && !announced) return;
      announced = Boolean(trackId);
      api("/api/listening-activity", {
        body: { trackId, playing: state.playing, positionMs: Math.floor(state.position) },
        keepalive: true,
      }).catch(() => {});
    };
    publish();
    const unsubscribe = usePlayer.subscribe((next, previous) => {
      if (next.currentId !== previous.currentId || next.playing !== previous.playing) publish(next);
    });
    // A paused player has nothing new to say; its last update simply expires.
    const timer = setInterval(() => usePlayer.getState().playing && publish(), HEARTBEAT);
    return () => {
      clearInterval(timer);
      unsubscribe();
    };
  }, [uid, enabled]);

  return null;
}

"use client";

import { useEffect } from "react";
import { publishesActivity } from "@/lib/activity";
import { useAuth } from "@/lib/client/auth";
import { api } from "@/lib/client/api";
import { useMe } from "@/lib/client/me";
import { usePlayer } from "@/lib/client/player/store";

export function ListeningActivityPublisher() {
  const { status } = useAuth();
  const { data: me } = useMe();
  const uid = status === "signedIn" ? me?.user.uid : undefined;
  const enabled = Boolean(me?.user && publishesActivity(me.user));

  useEffect(() => {
    if (!uid || !enabled) return;
    const publish = (state = usePlayer.getState(), clear = false) => {
      if (!state.currentId && !clear) return;
      api("/api/listening-activity", {
        body: { trackId: state.currentId, playing: state.playing, positionMs: Math.floor(state.position) },
        keepalive: true,
      }).catch(() => {});
    };
    publish();
    const unsubscribe = usePlayer.subscribe((next, previous) => {
      if (next.currentId !== previous.currentId || next.playing !== previous.playing) publish(next, Boolean(previous.currentId));
    });
    const timer = setInterval(publish, 20_000);
    return () => {
      clearInterval(timer);
      unsubscribe();
    };
  }, [uid, enabled]);

  return null;
}

"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/client/api";
import { useCatalog } from "@/lib/client/catalog";
import { useAuth } from "@/lib/client/auth";
import { usePlayer } from "@/lib/client/player/store";
import { useLocalSetting } from "@/lib/client/settings";
import type { ListeningDays } from "@/lib/analytics/days";
import type { MixSummary } from "@/lib/types";
import { TimeRing } from "../kit/widgets/time-ring";
import { useSleepRemaining } from "../player/playback-settings";

const SESSION = 25;

/** Salt's Home: today's listening against a focus goal, and a one-tap focus session. */
export function FocusRing({ mix, className }: { mix?: MixSummary; className?: string }) {
  const { status } = useAuth();
  const { catalog } = useCatalog();
  const [goal, setGoal] = useLocalSetting<string>("pepper.focusGoal", "120");
  const { data } = useSWR<{ days: ListeningDays }>(status === "signedIn" ? `/api/me/stats?tz=${new Date().getTimezoneOffset()}` : null, fetcher, { refreshInterval: 60_000 });
  const sleepAt = usePlayer((s) => s.sleepAt);
  const total = usePlayer((s) => s.sleepMinutes);
  const remaining = useSleepRemaining();
  const current = usePlayer((s) => s.currentId);
  const tracks = (mix?.trackIds ?? []).filter((id) => catalog?.byId.has(id));

  const start = () => {
    const player = usePlayer.getState();
    // Carry on with what is queued up; otherwise begin today's first soundscape.
    if (!player.currentId && mix && tracks.length) player.playList(tracks, 0, { type: "mix", id: mix.id, name: mix.title, href: `/mix/${mix.id}` });
    else if (!player.playing) player.setPlaying(true);
    player.setSleep(SESSION);
  };

  return (
    <TimeRing
      title="Focus today"
      minutes={data?.days.today.minutes ?? 0}
      goal={Math.max(30, Number(goal) || 120)}
      onGoalChange={(next) => setGoal(String(next))}
      session={sleepAt !== null && remaining !== null && total !== null ? { remaining, totalMinutes: total } : null}
      sessionMinutes={SESSION}
      canStart={Boolean(current) || tracks.length > 0}
      onStart={start}
      onStop={() => usePlayer.getState().setSleep(null)}
      className={className}
    />
  );
}

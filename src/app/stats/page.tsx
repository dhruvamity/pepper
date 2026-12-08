"use client";

import Link from "next/link";
import useSWR from "swr";
import { CheckIcon, NextIcon, PlayIcon } from "@/components/icons";
import { Meter } from "@/components/kit/meter";
import { Plate } from "@/components/kit/plate";
import { ActivityTimeline, type ActivityItem } from "@/components/kit/widgets/activity-timeline";
import { GoalRings } from "@/components/kit/widgets/goal-rings";
import { Leaderboard3D, type PodiumEntry } from "@/components/kit/widgets/leaderboard-3d";
import { PetalChart } from "@/components/kit/widgets/petal-chart";
import { TopBar } from "@/components/nav/top-bar";
import { EmptyState } from "@/components/ui/collection";
import { Cover } from "@/components/ui/cover";
import type { ListeningDays } from "@/lib/analytics/days";
import { fetcher } from "@/lib/client/api";
import { artistImage, useCatalog } from "@/lib/client/catalog";
import { usePlayer } from "@/lib/client/player/store";
import { formatCount, glowHue, timeAgo } from "@/lib/util";

interface Stats {
  totalMs: number;
  totalPlays: number;
  uniqueTracks: number;
  uniqueArtists: number;
  skipRate: number;
  topTracks: { id: string; plays: number }[];
  topArtists: { id: string; plays: number }[];
  topGenres: { name: string; share: number }[];
  hours: number[];
  persona: string;
  days: ListeningDays;
  obsession?: string;
  recent: { trackId: string; at: number; outcome: string }[];
}

const HOURS = Array.from({ length: 24 }, (_, h) => `${h % 12 || 12}${h < 12 ? "am" : "pm"}`);
const HOUR_MARKS = { 0: "12am", 6: "6am", 12: "12pm", 18: "6pm" };
const OUTCOMES = [
  { value: "complete", label: "Finished" },
  { value: "skip", label: "Skipped" },
] as const;

export default function StatsPage() {
  const { data } = useSWR<Stats>(`/api/me/stats?tz=${new Date().getTimezoneOffset()}`, fetcher);
  const { catalog } = useCatalog();
  const obsession = data?.obsession ? catalog?.byId.get(data.obsession) : undefined;

  const artists: PodiumEntry[] = (data?.topArtists ?? []).flatMap((a) => {
    const artist = catalog?.artists.get(a.id);
    return artist ? [{ id: a.id, name: artist.name, score: a.plays, href: `/artist/${a.id}`, art: <Cover image={artistImage(artist)} kind="artist" rounded="rounded-full" className="h-full w-full" /> }] : [];
  });
  const recent: ActivityItem[] = (data?.recent ?? []).flatMap((r, i) => {
    const t = catalog?.byId.get(r.trackId);
    if (!t) return [];
    const outcome = r.outcome === "complete" ? "Finished" : r.outcome === "skip" ? "Skipped" : "Played";
    return [{
      id: `${r.trackId}-${r.at}-${i}`,
      kind: r.outcome,
      who: <Link href={`/track/${t.id}`} className="hover:underline">{t.title}</Link>,
      text: t.artists.map((a) => a.name).join(", "),
      when: `${timeAgo(r.at)} · ${outcome}`,
      icon: r.outcome === "complete" ? <CheckIcon size={15} /> : r.outcome === "skip" ? <NextIcon size={14} /> : <PlayIcon size={13} />,
      trailing: <Cover image={t.cover} className="h-10 w-10" />,
    }];
  });

  return (
    <div className="pb-6">
      <TopBar showBack={false}>
        <h1 className="text-2xl font-semibold">Your stats</h1>
      </TopBar>
      <div className="space-y-4 px-2 pt-2 sm:px-4">
        <Plate hue={glowHue(obsession?.cover?.color)} glow={0.45} grain className="p-5 sm:p-7">
          <p className="eyebrow">Your listening</p>
          {data ? (
            <h2 className="text-balance mt-2 text-4xl font-semibold leading-[1.05] tracking-tight sm:text-6xl">{data.persona}</h2>
          ) : (
            <div className="mt-3 h-10 w-2/3 animate-pulse rounded-control bg-well sm:h-14" />
          )}
          {obsession && (
            <p className="mt-3 text-sm text-essential/75">
              Current obsession:{" "}
              <Link href={`/track/${obsession.id}`} className="font-semibold text-essential hover:underline">
                {obsession.title}
              </Link>{" "}
              by {obsession.artists.map((a) => a.name).join(", ")}
            </p>
          )}
        </Plate>

        {!data ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-24 animate-pulse rounded-card bg-well" />
            ))}
          </div>
        ) : data.totalPlays === 0 ? (
          <EmptyState title="No listening history yet" body="Play some music — your top songs, artists and habits will show up here." />
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                [formatCount(Math.round(data.totalMs / 60000)), "minutes listened"],
                [formatCount(data.totalPlays), "plays"],
                [formatCount(data.uniqueArtists), "artists"],
                [`${Math.round((1 - data.skipRate) * 100)}%`, "songs played through"],
              ].map(([value, label]) => (
                <Plate key={label} className="flex flex-col-reverse justify-end gap-2 p-4 sm:p-5">
                  <dt className="eyebrow">{label}</dt>
                  <dd className="num text-4xl sm:text-[44px]">{value}</dd>
                </Plate>
              ))}
            </dl>

            <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
              <div className="lg:col-span-2">
                <GoalRings
                  title="Today"
                  note={data.days.average ? `Against your average over ${data.days.activeDays} other day${data.days.activeDays === 1 ? "" : "s"} in the last two weeks` : undefined}
                  empty={`${data.days.today.minutes} min listened today. Once you have a second day of listening, today is measured against your average.`}
                  goals={
                    data.days.average
                      ? [
                          { label: "Minutes", value: data.days.today.minutes, target: Math.max(1, data.days.average.minutes), unit: "min" },
                          { label: "Plays", value: data.days.today.plays, target: Math.max(1, data.days.average.plays) },
                          { label: "Played to the end", value: data.days.today.completes, target: Math.max(1, data.days.average.completes) },
                        ]
                      : []
                  }
                />
              </div>
              <Leaderboard3D title="Top artists" unit="plays" entries={artists} />
              <PetalChart title="Listening clock" caption="When you press play, by hour of day" unit="plays" values={data.hours} labels={HOURS} marks={HOUR_MARKS} />

              <Plate as="section" className="p-3">
                <h2 className="px-2 pb-1 pt-2 text-[15px] font-semibold">Top songs</h2>
                <ol>
                  {data.topTracks.map((x, i) => {
                    const t = catalog?.byId.get(x.id);
                    if (!t) return null;
                    return (
                      <li key={x.id}>
                        <button
                          type="button"
                          onClick={() => usePlayer.getState().playList(data.topTracks.map((y) => y.id), i, { type: "other", name: "Your top songs" })}
                          className="flex w-full items-center gap-3 rounded-control p-2 text-left"
                        >
                          <span className="meta w-5 text-right text-xs text-subdued">{i + 1}</span>
                          <Cover image={t.cover} className="h-11 w-11 shrink-0" />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-sm font-medium">{t.title}</span>
                            <span className="block truncate text-[13px] text-subdued">{t.artists.map((a) => a.name).join(", ")}</span>
                          </span>
                          <span className="meta text-xs text-subdued">{x.plays}×</span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </Plate>

              <div className="min-w-0 space-y-4">
                <Plate as="section" className="p-5">
                  <h2 className="mb-4 text-[15px] font-semibold">Your genres</h2>
                  <div className="space-y-3.5">
                    {data.topGenres.map((g) => (
                      <Meter key={g.name} label={g.name} value={`${Math.round(g.share * 100)}%`} share={g.share} />
                    ))}
                  </div>
                </Plate>
                <ActivityTimeline title="Recently played" items={recent} filters={OUTCOMES} max={12} empty="No plays match this filter." />
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

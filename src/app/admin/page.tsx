"use client";

import Link from "next/link";
import { useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { BackendHealth } from "@/components/admin/backend-health";
import { ColumnChart, RankList, SERIES_1, SERIES_2, StatTile, SERIES } from "@/components/admin/charts";
import { PersonAvatar } from "@/components/kit/avatar";
import { Button, buttonClass } from "@/components/kit/button";
import { cx } from "@/components/kit/cx";
import { Plate } from "@/components/kit/plate";
import { Segmented } from "@/components/kit/segmented";
import { CohortRetention } from "@/components/kit/widgets/cohort-retention";
import { ConversionFunnel } from "@/components/kit/widgets/conversion-funnel";
import { SourceBars } from "@/components/kit/widgets/source-bars";
import { LiveVisitors } from "@/components/kit/widgets/live-visitors";
import { LogStream, type LogLevel } from "@/components/kit/widgets/log-stream";
import { PlaysPulse } from "@/components/kit/widgets/revenue-pulse";
import { UsageMeters } from "@/components/kit/widgets/usage-meters";
import { Cover } from "@/components/ui/cover";
import { periodChange, recentListeners, PLAY_GROUPS, type Cohort } from "@/lib/admin-metrics";
import { api, fetcher } from "@/lib/client/api";
import { artistImage, useCatalog } from "@/lib/client/catalog";
import { toast } from "@/lib/client/toast";
import { formatBytes, formatCount, formatDuration, timeAgo } from "@/lib/util";

interface Rate {
  plays: number;
  completes: number;
  skips: number;
  completionRate: number;
  skipRate: number;
}
interface Analytics {
  range: { from: string; to: string; days: number };
  kpis: {
    tracks: number;
    artists: number;
    albums: number;
    users: number;
    newUsers: number;
    plays: number;
    hours: number;
    completionRate: number;
    skipRate: number;
    dau: number;
    wau: number;
    mau: number;
    libraryHours: number;
  };
  series: { day: string; plays: number; minutes: number; users: number; groups: number[] }[];
  hours: number[];
  topTracks: { id: string; plays: number }[];
  topArtists: { id: string; plays: number }[];
  topGenres: { name: string; plays: number }[];
  mostSkipped: { id: string; skipRate: number; events: number }[];
  recommendations: { recommended: Rate; organic: Rate; bySource: Record<string, { plays: number; completes: number; skips: number }> };
  recent: { id: string; at: number; user: string; trackId: string; outcome: string; listenedMs: number; durationMs: number; source: string }[];
  users: { uid: string; name: string; email?: string; lastSeenAt: number; createdAt: number }[];
  storage: { id: string; label: string; bucket?: string; quotaBytes: number; used: number; objects: number }[];
  backends: { db: string; storage: string; strategy: string };
}

/** The report plus when it was read, so “now” on this page means the moment of the reading. */
const readAnalytics = async (path: string) => ({ ...(await api<Analytics>(path)), readAt: Date.now() });

const LISTENING_WINDOW_MS = 15 * 60_000;
const OUTCOMES: readonly LogLevel[] = [
  { value: "complete", label: "Finished", tone: "success" },
  { value: "stream", label: "Played", tone: "accent" },
  { value: "skip", label: "Skipped", tone: "warning" },
  { value: "brief", label: "Brief", tone: "quiet" },
];

const pct = (v: number) => `${Math.round(v * 100)}%`;
const shortDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString(undefined, { month: "short", day: "numeric", timeZone: "UTC" });
const clock = (at: number, now: number) => {
  const when = new Date(at);
  const time = when.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  return when.toDateString() === new Date(now).toDateString() ? time : `${when.toLocaleDateString(undefined, { month: "short", day: "numeric" })} ${time}`;
};

function Card({ title, sub, children, action, className }: { title: string; sub?: string; children: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <Plate as="section" className={cx("min-w-0 p-5", className)}>
      <div className="mb-4 flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-semibold">{title}</h2>
          {sub && <p className="mt-0.5 text-xs text-subdued">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </Plate>
  );
}

export default function AdminDashboard() {
  const { mutate } = useSWRConfig();
  const [days, setDays] = useState(30);
  const { data, isLoading, error } = useSWR(`/api/admin/analytics?days=${days}`, readAnalytics, { keepPreviousData: true, refreshInterval: 60_000 });
  // The report stops at 90 days, so only the shorter ranges have an earlier period to compare with.
  const { data: longer } = useSWR<Analytics>(days * 2 <= 90 ? `/api/admin/analytics?days=${days * 2}` : null, fetcher);
  // Eight weeks of daily totals: fetched once per visit, not on the dashboard's refresh.
  const { data: retention } = useSWR<{ weeks: number; cohorts: Cohort[]; partial: boolean }>("/api/admin/retention", fetcher, { revalidateOnFocus: false });
  // The library being managed is Pepper's own, whichever mode the app is in.
  const { catalog } = useCatalog("pepper");
  const [showTable, setShowTable] = useState(false);
  const [reconciling, setReconciling] = useState(false);
  const k = data?.kpis;

  const recount = async () => {
    setReconciling(true);
    try {
      await api("/api/admin/storage", { method: "POST" });
      await mutate(`/api/admin/analytics?days=${days}`);
      toast("Storage usage re-counted", "success");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setReconciling(false);
    }
  };

  const range = (
    <Segmented
      size="sm"
      label="Range"
      options={[7, 30, 90].map((d) => ({ value: String(d), label: <>{d}d<span className="sr-only"> (last {d} days)</span></> }))}
      value={String(days)}
      onChange={(v) => setDays(Number(v))}
    />
  );

  if (!data) {
    return (
      <div className="space-y-4 px-4 pb-6 sm:px-6">
        <h2 className="sr-only">Dashboard</h2>
        {error ? <p className="py-10 text-center text-sm text-danger">{(error as Error).message}</p> : <div aria-hidden className="h-64 animate-pulse rounded-card bg-card" />}
      </div>
    );
  }

  const change = periodChange(longer?.series, data.range.days);
  const listening = recentListeners(data.recent, data.readAt, LISTENING_WINDOW_MS);
  const title = (id: string) => catalog?.byId.get(id)?.title ?? "a deleted song";
  const sources = Object.entries(data.recommendations.bySource)
    .filter(([, v]) => v.plays)
    .map(([s, v]) => `${s} ${v.plays}`)
    .join(" · ");
  const funnel = (value: string, label: string, hue: string, r: Rate) => ({
    value,
    label,
    hue,
    stages: [
      { label: "Started", value: r.plays + r.skips },
      { label: "Played", value: r.plays },
      { label: "Finished", value: r.completes },
    ],
  });

  return (
    <div className={cx("space-y-4 px-4 pb-6 sm:px-6", isLoading && "opacity-60")}>
      <p className="meta text-right text-xs text-subdued">
        db {data.backends.db} · storage {data.backends.storage} ({data.backends.strategy})
      </p>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <PlaysPulse
          className="min-w-0 lg:col-span-2"
          title="Plays pulse"
          controls={range}
          points={data.series.map((s) => ({ label: shortDay(s.day), value: s.plays }))}
          change={change?.ratio ?? null}
          note={
            data.range.days * 2 > 90
              ? `Last ${data.range.days} days. Reports go back 90 days, so there is no earlier period to compare.`
              : !change
                ? `Last ${data.range.days} days`
                : change.ratio === null
                  ? `Last ${data.range.days} days. Nothing played in the ${data.range.days} days before.`
                  : `Last ${data.range.days} days, against ${change.previous.toLocaleString("en-US")} in the ${data.range.days} before`
          }
        />
        <LiveVisitors
          className="min-w-0"
          title="Listening now"
          note="People with a play reported in the last 15 minutes"
          reading={{
            at: data.readAt,
            value: listening.length,
            who: listening.length ? (
              <ul className="space-y-2">
                {listening.slice(0, 4).map((e) => (
                  <li key={e.user} className="flex items-center gap-2.5">
                    <PersonAvatar name={e.user} size={28} />
                    <span className="min-w-0 flex-1 truncate text-[13px]">
                      <span className="font-semibold">{e.user}</span> <span className="text-subdued">{title(e.trackId)}</span>
                    </span>
                    <span className="meta shrink-0 text-[11px] text-subdued">{timeAgo(e.at, data.readAt)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-subdued">Nobody in the last few minutes.</p>
            ),
          }}
        />
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <StatTile label="Plays" value={formatCount(k!.plays)} sub={`last ${data.range.days} days`} />
        <StatTile label="Listening time" value={k!.hours < 1 ? `${Math.round(k!.hours * 60)} min` : `${k!.hours.toFixed(k!.hours < 10 ? 1 : 0)} h`} sub={`${Math.round((k!.hours * 60) / Math.max(1, k!.mau))} min per listener`} />
        <StatTile label="Active listeners" value={String(k!.mau)} sub={`${k!.dau} today · ${k!.wau} this week`} />
        <StatTile label="Finish rate" value={pct(k!.completionRate)} sub="streams played to the end" />
        <StatTile label="Skip rate" value={pct(k!.skipRate)} sub="skipped in the first 30 s" />
        <StatTile label="Library" value={formatCount(k!.tracks)} sub={`${k!.artists} artists · ${k!.albums} albums · ${k!.libraryHours.toFixed(1)} h`} />
      </div>

      <Card
        title="Plays per day"
        sub={`${shortDay(data.range.from)} – ${shortDay(data.range.to)}`}
        action={
          <Button size="sm" variant="ghost" onClick={() => setShowTable(!showTable)}>
            {showTable ? "Show chart" : "Show table"}
          </Button>
        }
      >
        {showTable ? (
          <div tabIndex={0} role="region" aria-label="Plays per day table" className="scroll-area max-h-72 overflow-y-auto">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-elevated">
                <tr className="eyebrow">
                  <th className="py-2 font-medium">Day</th>
                  <th className="py-2 text-right font-medium">Plays</th>
                  <th className="py-2 text-right font-medium">Minutes</th>
                  <th className="py-2 text-right font-medium">Listeners</th>
                </tr>
              </thead>
              <tbody>
                {[...data.series].reverse().map((s) => (
                  <tr key={s.day} className="border-t border-hair">
                    <td className="py-1.5">{shortDay(s.day)}</td>
                    <td className="meta py-1.5 text-right">{s.plays}</td>
                    <td className="meta py-1.5 text-right">{s.minutes}</td>
                    <td className="meta py-1.5 text-right">{s.users}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <ColumnChart
            ariaLabel="Plays per day"
            xEvery={data.range.days <= 7 ? 1 : data.range.days <= 30 ? 5 : 15}
            data={data.series.map((s) => ({
              label: shortDay(s.day),
              value: s.plays,
              detail: [
                { k: "Minutes", v: s.minutes.toLocaleString() },
                { k: "Listeners", v: String(s.users) },
              ],
            }))}
          />
        )}
      </Card>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <div className="min-w-0">
          <SourceBars
            title="Plays by source"
            series={PLAY_GROUPS.map((g, i) => ({ label: g.label, colour: SERIES[i] }))}
            days={data.series.map((s) => ({ label: shortDay(s.day), values: s.groups }))}
          />
        </div>
        <div className="min-w-0">
          <CohortRetention
            title="Weekly retention"
            note={retention?.partial ? "The 1,000 most recently seen listeners, by the week they joined" : "Listeners grouped by the week they joined"}
            cohorts={retention?.cohorts ?? []}
            weeks={retention?.weeks ?? 8}
            loading={!retention}
          />
        </div>
      </div>

      {/* grid-cols-1 = minmax(0, 1fr): without it, phones get an auto-sized column that wide content can stretch past the screen. */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ConversionFunnel
          title="Recommendation funnel"
          sub="Plays from mixes, radio and autoplay against songs listeners picked themselves"
          groups={[funnel("recommended", "Recommended", SERIES_1, data.recommendations.recommended), funnel("organic", "Chosen", SERIES_2, data.recommendations.organic)]}
          footer={`Plays by source: ${sources || "none yet"}`}
        />
        <Card title="Listening clock" sub="Plays by hour of day (listener's local time)">
          <ColumnChart ariaLabel="Plays by hour of day" xEvery={6} height={220} data={data.hours.map((v, h) => ({ label: `${String(h).padStart(2, "0")}:00`, value: v }))} />
        </Card>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <UsageMeters
          title="Storage"
          sub={
            data.storage.length < 2
              ? "All uploads go to this bucket"
              : data.backends.strategy === "balance"
                ? "Each upload goes to the bucket with the most free space"
                : "Uploads fill one bucket at a time, moving on when it is full"
          }
          format={formatBytes}
          action={
            <Button size="sm" variant="ghost" disabled={reconciling} onClick={recount}>
              {reconciling ? "Counting…" : "Re-count"}
            </Button>
          }
          items={data.storage.map((p) => ({
            id: p.id,
            label: p.label,
            detail: `${p.bucket ? `${p.bucket} · ` : ""}${p.objects} files`,
            used: p.used,
            limit: p.quotaBytes,
            note:
              p.quotaBytes === 0
                ? "Quota is 0: still plays its songs, takes no new uploads"
                : p.used / p.quotaBytes > 0.85
                  ? data.storage.length > 1
                    ? "Almost full: new uploads go to the other buckets"
                    : "Almost full: raise the quota or add another bucket"
                  : undefined,
          }))}
        />
        <BackendHealth />
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card title="Top songs">
          <RankList
            rows={data.topTracks.map((t) => {
              const tr = catalog?.byId.get(t.id);
              return { key: t.id, label: tr?.title ?? t.id, sub: tr?.artists.map((a) => a.name).join(", "), value: t.plays, lead: <Cover image={tr?.cover} className="h-9 w-9 shrink-0" /> };
            })}
          />
        </Card>
        <Card title="Top artists">
          <RankList
            rows={data.topArtists.map((a) => {
              const ar = catalog?.artists.get(a.id);
              return { key: a.id, label: ar?.name ?? a.id, value: a.plays, lead: <Cover image={artistImage(ar)} className="h-9 w-9 shrink-0" rounded="rounded-full" kind="artist" /> };
            })}
          />
        </Card>
        <Card title="Top genres">
          <RankList rows={data.topGenres.map((g) => ({ key: g.name, label: g.name, value: g.plays }))} />
        </Card>
      </div>

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <LogStream
          className="min-w-0"
          title="Recent plays"
          levels={OUTCOMES}
          empty="No listening yet."
          lines={[...data.recent].reverse().map((e) => {
            const t = catalog?.byId.get(e.trackId);
            return {
              id: e.id,
              time: clock(e.at, data.readAt),
              level: e.outcome,
              source: e.source,
              message: `${e.user} · ${title(e.trackId)}`,
              detail: [
                { k: "Listener", v: e.user },
                { k: "Song", v: t ? <Link href={`/track/${t.id}`} className="underline">{t.title}</Link> : "a deleted song" },
                { k: "Listened", v: `${formatDuration(e.listenedMs)} of ${formatDuration(e.durationMs)}` },
                { k: "From", v: e.source },
                { k: "When", v: new Date(e.at).toLocaleString() },
              ],
            };
          })}
        />
        <div className="min-w-0 space-y-4">
          <Card title="Most skipped" sub="Songs listeners skip early (min. 3 plays)">
            <ul className="space-y-2.5">
              {data.mostSkipped.map((s) => {
                const t = catalog?.byId.get(s.id);
                return (
                  <li key={s.id} className="flex items-center gap-3 text-sm">
                    <Cover image={t?.cover} className="h-9 w-9 shrink-0" />
                    <span className="min-w-0 flex-1 truncate">{t?.title}</span>
                    <span className="meta text-xs text-subdued">
                      {pct(s.skipRate)} of {s.events}
                    </span>
                  </li>
                );
              })}
              {!data.mostSkipped.length && <li className="py-4 text-center text-sm text-subdued">Not enough data yet.</li>}
            </ul>
          </Card>
          <Card title="Listeners" sub={`${k!.users} total · ${k!.newUsers} new in the last ${data.range.days} days`}>
            <ul className="divide-y divide-hair text-sm">
              {data.users.slice(0, 8).map((u) => (
                <li key={u.uid} className="flex items-center gap-3 py-2">
                  <PersonAvatar name={u.name} size={32} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-semibold">{u.name}</div>
                    <div className="meta truncate text-xs text-subdued">{u.email ?? u.uid}</div>
                  </div>
                  <span className="meta shrink-0 text-xs text-subdued">seen {new Date(u.lastSeenAt).toLocaleDateString()}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
      <p className="text-center">
        <Link href="/admin/upload" className={buttonClass({ variant: "ghost", size: "sm" })}>
          Upload more music
        </Link>
      </p>
    </div>
  );
}

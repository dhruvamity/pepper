"use client";

import Link from "next/link";
import useSWR from "swr";
import { fetcher } from "@/lib/client/api";
import { useUI } from "@/lib/client/ui";
import { languageName, normalizeLanguage } from "@/lib/metadata/language";
import type { Lyrics, Track } from "@/lib/types";
import { formatBytes, formatDuration } from "@/lib/util";
import { buttonClass } from "../../kit/button";
import { cx } from "../../kit/cx";
import { AudioFeatureBars } from "../audio-features";
import { Cover } from "../cover";
import { Sheet } from "../sheet";

/** Technical facts read better in the mono face. */
const MONO = new Set(["Track", "Released", "Duration", "ISRC", "File"]);

type FullTrack = Omit<Track, "audio" | "uploadedBy"> & {
  format: { codec?: string; container?: string; bitrate?: number; sampleRate?: number; channels?: number; lossless?: boolean; size: number; provider: string };
};

export function CreditsSheet() {
  const id = useUI((s) => s.credits);
  const close = () => useUI.getState().openCredits(null);
  const { data } = useSWR<{ track: FullTrack; lyrics: Lyrics | null }>(id ? `/api/tracks/${id}` : null, fetcher);
  const t = data?.track;
  const rows: [string, React.ReactNode][] = t
    ? ([
        ["Performed by", t.artists.map((a) => a.name).join(", ")],
        ["Album artist", t.albumArtist?.name],
        ["Composed by", t.composers?.join(", ")],
        ["Lyrics by", t.lyricists?.join(", ")],
        ["Produced by", t.producers?.join(", ")],
        ["From", t.film],
        ["Album", t.album.title],
        ["Track", t.trackNo ? `${t.trackNo}${t.trackTotal ? ` of ${t.trackTotal}` : ""}${t.discNo && (t.discTotal ?? 1) > 1 ? ` · Disc ${t.discNo}` : ""}` : undefined],
        ["Genre", t.genres.join(", ")],
        ["Released", t.releaseDate ?? t.year],
        ["Duration", formatDuration(t.durationMs)],
        ["Label", t.label],
        ["Copyright", t.copyright],
        ["ISRC", t.isrc],
        ["Language", languageName(normalizeLanguage(t.language) ?? t.language)],
        [
          "File",
          [t.format.codec, t.format.bitrate ? `${Math.round(t.format.bitrate / 1000)} kbps` : "", t.format.sampleRate ? `${(t.format.sampleRate / 1000).toFixed(1)} kHz` : "", formatBytes(t.format.size)]
            .filter(Boolean)
            .join(" · "),
        ],
        ["Stored on", t.format.provider === "r2" ? "Cloudflare R2" : "Backblaze B2"],
        ["Source", t.sourceUrl ? <a href={t.sourceUrl} target="_blank" rel="noreferrer" className="break-all text-accent hover:underline">{t.sourceUrl}</a> : undefined],
      ] as [string, React.ReactNode][]).filter(([, v]) => v !== undefined && v !== "" && v !== null)
    : [];
  return (
    <Sheet open={Boolean(id)} onClose={close} label="Credits" wide>
      <div className="px-6 pb-4 pt-5">
        <h2 className="text-2xl font-semibold">Credits</h2>
        {!t ? (
          <div className="mt-6 h-40 animate-pulse rounded-control bg-well" />
        ) : (
          <>
            <div className="mt-4 flex items-center gap-3">
              <Cover image={t.cover} className="h-16 w-16" />
              <div className="min-w-0">
                <div className="truncate text-lg font-semibold">{t.title}</div>
                {t.subtitle && <div className="truncate text-sm text-subdued">{t.subtitle}</div>}
              </div>
            </div>
            <dl className="mt-5 divide-y divide-line">
              {rows.map(([k, v]) => (
                <div key={k} className="grid grid-cols-[120px_1fr] gap-3 py-2 text-sm">
                  <dt className="eyebrow pt-0.5">{k}</dt>
                  <dd className={cx("min-w-0 text-essential", MONO.has(k) && "meta")}>{v}</dd>
                </div>
              ))}
            </dl>
            {t.features && (
              <div className="mt-5">
                <h3 className="eyebrow mb-3">Audio analysis</h3>
                <AudioFeatureBars f={t.features} />
              </div>
            )}
            <div className="mt-5 flex gap-3">
              <Link href={`/album/${t.album.id}`} onClick={close} className={buttonClass()}>
                View album
              </Link>
            </div>
          </>
        )}
      </div>
    </Sheet>
  );
}

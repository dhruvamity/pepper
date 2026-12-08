"use client";

import useSWR from "swr";
import { fetcher } from "@/lib/client/api";
import { useCatalog } from "@/lib/client/catalog";
import { usePlayer, type PlayContext } from "@/lib/client/player/store";
import { tuneKey, useTune } from "@/lib/client/tune";
import { NEUTRAL, isTuned, tuneParams, type Tune } from "@/lib/recs/tune";
import { MixTuner } from "../kit/widgets/mix-tuner";
import { Cover } from "./cover";

/** The sliders for one mix or song radio, wired to autoplay. */
export function TunePanel({ context, seeds, title, className }: { context: PlayContext; seeds: string[]; title: string; className?: string }) {
  const key = tuneKey(context)!;
  const [tune, setTune] = useTune(key);
  return (
    <MixTuner
      title={title}
      note="Steers what autoplay plays once this runs out."
      value={tune}
      onChange={(next) => {
        setTune(next);
        usePlayer.getState().retune();
      }}
      preview={<Picks seeds={seeds} tune={tune} />}
      comparison={<Picks seeds={seeds} tune={NEUTRAL} />}
      className={className}
    />
  );
}

/** The first songs autoplay would line up after these seeds. */
function Picks({ seeds, tune }: { seeds: string[]; tune: Tune }) {
  const { catalog } = useCatalog();
  const anchor = seeds.slice(0, 5);
  const q = new URLSearchParams({ mode: "autoplay", limit: "5", anchor: anchor.join(","), exclude: seeds.slice(0, 100).join(","), ...tuneParams(tune) });
  const { data, error } = useSWR<{ items: { id: string; reason: string }[] }>(anchor.length ? `/api/radio?${q}` : null, fetcher, { revalidateOnFocus: false, keepPreviousData: true });
  if (error) return <p className="py-4 text-[13px] text-subdued">Couldn’t load the picks.</p>;
  if (!data) return <p className="py-4 text-[13px] text-subdued">{anchor.length ? "Finding songs…" : "Nothing to build on yet."}</p>;
  const tracks = data.items.map((i) => catalog?.byId.get(i.id)).filter((t) => t !== undefined);
  if (!tracks.length) return <p className="py-4 text-[13px] text-subdued">No other songs to pick from yet.</p>;
  return (
    <ol className="space-y-1">
      {tracks.map((t) => (
        <li key={t.id} className="flex items-center gap-3 rounded-control py-1">
          <Cover image={t.cover} className="h-9 w-9 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{t.title}</span>
            <span className="block truncate text-xs text-subdued">{t.artists.map((a) => a.name).join(", ")}</span>
          </span>
          {isTuned(tune) && t.features && <span className="meta shrink-0 text-[11px] text-subdued">{[t.features.bpm ? `${t.features.bpm} BPM` : null, `${Math.round(t.features.energy * 100)}%`].filter(Boolean).join(" · ")}</span>}
        </li>
      ))}
    </ol>
  );
}

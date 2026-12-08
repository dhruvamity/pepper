"use client";

import { useState } from "react";
import { useCatalog } from "@/lib/client/catalog";
import { useAppMode } from "@/lib/client/mode";
import { usePlayer } from "@/lib/client/player/store";
import { useLocalSetting } from "@/lib/client/settings";
import { homePromoIds, uploadsThisWeek } from "@/lib/home-promos";
import type { MixSummary } from "@/lib/types";
import { PlanetIcon, SparkleIcon } from "../icons";
import { PromoCards, type Promo } from "../kit/widgets/promo-cards";

const read = (raw: string): string[] => {
  try {
    const value: unknown = JSON.parse(raw);
    return Array.isArray(value) ? value.filter((v) => typeof v === "string") : [];
  } catch {
    return [];
  }
};

/** This week's uploads and the way into Salt on Pepper's Home; Salt's own introduction inside Salt. */
export function HomePromos({ mix, className }: { mix?: MixSummary; className?: string }) {
  const { catalog } = useCatalog();
  const salt = useAppMode((s) => s.mode === "salt");
  const [raw, setRaw] = useLocalSetting<string>("pepper.promosDismissed", "[]");
  const [now] = useState(() => Date.now());
  if (!catalog) return null;
  const dismissed = read(raw);
  const fresh = salt ? [] : uploadsThisWeek(catalog.tracks, now);
  const soundscape = (mix?.trackIds ?? []).filter((id) => catalog.byId.has(id));

  const promos: Promo[] = homePromoIds({ salt, newSongs: fresh.length, now, dismissed }).map((id) => {
    if (id === "salt-cosmos")
      return {
        id,
        eyebrow: "Cosmos · 570+ soundscapes",
        title: "Built for long, unattended focus",
        body: "Daily-shuffled brain.fm soundscapes for deep work, creative ideation and all-day playback.",
        cta: soundscape.length ? "Play a soundscape" : undefined,
        onAction: () => usePlayer.getState().playList(soundscape, 0, { type: "mix", id: mix!.id, name: mix!.title, href: `/mix/${mix!.id}` }),
        icon: <PlanetIcon filled size={20} />,
      };
    if (id === "salt-intro")
      return { id, title: "Meet Salt", body: "Focus soundscapes and a session timer, in a cooler room of the same app.", cta: "Switch to Salt", onAction: () => useAppMode.getState().setMode("salt"), icon: <PlanetIcon filled size={20} /> };
    const first = catalog.byId.get(fresh[0]);
    return {
      id,
      eyebrow: "New this week",
      title: `${fresh.length} new song${fresh.length === 1 ? "" : "s"} in the library`,
      body: first ? `Latest: ${first.title} · ${first.artists.map((a) => a.name).join(", ")}` : undefined,
      cta: "Play them",
      onAction: () => usePlayer.getState().playList(fresh, 0, { type: "genre", id: "new", name: "New this week", href: "/genre/new" }),
      icon: <SparkleIcon size={20} />,
    };
  });

  return <PromoCards promos={promos} onDismiss={(id) => setRaw(JSON.stringify([...dismissed, id].slice(-30)))} className={className} />;
}

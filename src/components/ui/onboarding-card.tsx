"use client";

import Link from "next/link";
import { useMemo, useState, useSyncExternalStore } from "react";
import { useSWRConfig } from "swr";
import { api } from "@/lib/client/api";
import { artistImage, useCatalog } from "@/lib/client/catalog";
import { useMe } from "@/lib/client/me";
import { toast } from "@/lib/client/toast";
import { CheckIcon } from "../icons";
import { Button } from "../kit/button";
import { cx } from "../kit/cx";
import { Plate } from "../kit/plate";
import { Cover } from "../ui/cover";

const DISMISSED = "pepper.onboardingDismissed";
const listeners = new Set<() => void>();
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  window.addEventListener("storage", fn);
  return () => {
    listeners.delete(fn);
    window.removeEventListener("storage", fn);
  };
};
const readDismissed = () => {
  try {
    return localStorage.getItem(DISMISSED);
  } catch {
    return null;
  }
};

/**
 * Cold start without a full-screen gate: a card on Home with the biggest artists in the catalog.
 * Picking a few seeds the taste profile; "Not now" hides the card on this device, and the full
 * picker stays available at /onboarding.
 */
export function OnboardingCard() {
  const { data: me } = useMe();
  const { catalog } = useCatalog();
  const { mutate } = useSWRConfig();
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const uid = me?.user.uid;
  // The server snapshot reads as "dismissed" so the card never flashes before hydration.
  const dismissed = useSyncExternalStore(subscribe, readDismissed, () => uid ?? "") === uid;
  const artists = useMemo(() => [...(catalog?.artists.values() ?? [])].sort((a, b) => b.trackIds.length - a.trackIds.length).slice(0, 24), [catalog]);
  if (!me || me.user.onboarded || dismissed || artists.length < 3) return null;

  const finish = async () => {
    setBusy(true);
    try {
      await api("/api/me/onboarding", { body: { artistIds: picked } });
      await Promise.all([mutate("/api/me"), mutate("/api/home")]);
      toast(picked.length ? "Thanks! Home is now tuned to your taste" : "You can pick favourite artists any time");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };
  const dismiss = () => {
    try {
      localStorage.setItem(DISMISSED, uid!);
    } catch {
      /* ignore */
    }
    for (const fn of listeners) fn();
  };

  return (
    <section className="mx-2 mt-3 sm:mx-4" aria-label="Pick your favourite artists">
      <Plate className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Make Home yours</h2>
            <p className="mt-0.5 text-[13px] text-subdued">Pick a few artists you like and your mixes get personal right away.</p>
          </div>
          <Button size="sm" variant="ghost" onClick={dismiss}>
            Not now
          </Button>
        </div>
        <div className="no-scrollbar -mx-4 mt-4 flex gap-3 overflow-x-auto px-4 py-1 sm:-mx-5 sm:px-5">
          {artists.map((a) => {
            const on = picked.includes(a.id);
            return (
              <button key={a.id} type="button" onClick={() => setPicked(on ? picked.filter((x) => x !== a.id) : [...picked, a.id])} className="ow-tap flex w-[88px] shrink-0 flex-col items-center gap-2 rounded-card pb-1" aria-pressed={on}>
                <span className="relative block w-full">
                  <span className={cx("block rounded-full transition-[box-shadow,padding] duration-300", on && "p-1 shadow-[0_0_0_2px_var(--color-accent)]")}>
                    <Cover image={artistImage(a)} className="aspect-square w-full" rounded="rounded-full" kind="artist" />
                  </span>
                  {on && (
                    <span aria-hidden className="absolute right-0 top-0 grid h-6 w-6 animate-pop-in place-items-center rounded-full bg-accent text-on-accent">
                      <CheckIcon size={14} />
                    </span>
                  )}
                </span>
                <span className="line-clamp-2 text-center text-xs font-semibold leading-tight">{a.name}</span>
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Button variant="primary" disabled={busy || !picked.length} onClick={() => void finish()}>
            {picked.length >= 3 ? `Continue (${picked.length})` : picked.length ? `Pick ${3 - picked.length} more` : "Pick 3 artists"}
          </Button>
          <Link href="/onboarding" className="ow-tap rounded-full px-3 py-1.5 text-[13px] font-semibold text-subdued hover:text-essential">
            Browse all artists
          </Link>
        </div>
      </Plate>
    </section>
  );
}

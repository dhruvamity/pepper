"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { useSWRConfig } from "swr";
import { CheckIcon, SearchIcon } from "@/components/icons";
import { Button } from "@/components/kit/button";
import { cx } from "@/components/kit/cx";
import { Plate } from "@/components/kit/plate";
import { Cover } from "@/components/ui/cover";
import { api } from "@/lib/client/api";
import { artistImage, useCatalog } from "@/lib/client/catalog";
import { toast } from "@/lib/client/toast";
import { fold } from "@/lib/util";

/** Cold start: pick a few artists so the very first home feed is already personal. */
export default function OnboardingPage() {
  const { mutate } = useSWRConfig();
  const { catalog } = useCatalog();
  const router = useRouter();
  const [picked, setPicked] = useState<string[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const artists = useMemo(() => {
    const list = [...(catalog?.artists.values() ?? [])].sort((a, b) => b.trackIds.length - a.trackIds.length);
    const f = fold(q);
    return f ? list.filter((a) => fold(a.name).includes(f)) : list;
  }, [catalog, q]);

  const done = async (skip = false) => {
    setBusy(true);
    try {
      await api("/api/me/onboarding", { body: { artistIds: skip ? [] : picked } });
      await Promise.all([mutate("/api/me"), mutate("/api/home")]);
      router.replace("/");
    } catch (e) {
      toast((e as Error).message, "error");
      sessionStorage.setItem("pepper.skipOnboarding", "1");
      router.replace("/");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="min-h-dvh bg-surface pb-36">
      <div className="sticky top-0 z-10 bg-surface/90 px-4 pb-4 pt-[max(24px,env(safe-area-inset-top))] backdrop-blur-xl sm:px-8">
        <h1 className="text-balance text-center text-2xl font-semibold tracking-tight sm:text-3xl">Choose 3 or more artists you like.</h1>
        <div className="field mx-auto mt-4 flex h-12 max-w-md items-center gap-2.5 rounded-full! px-4">
          <SearchIcon size={20} className="shrink-0 text-subdued" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="h-full min-w-0 flex-1 bg-transparent text-essential outline-none placeholder:text-subdued focus-visible:outline-none" aria-label="Search artists" />
        </div>
      </div>
      <div className="mx-auto grid max-w-5xl grid-cols-3 gap-x-4 gap-y-6 px-4 pt-3 sm:grid-cols-4 sm:px-8 lg:grid-cols-6">
        {artists.map((a) => {
          const on = picked.includes(a.id);
          return (
            <button key={a.id} type="button" onClick={() => setPicked(on ? picked.filter((x) => x !== a.id) : [...picked, a.id])} className="ow-tap flex flex-col items-center gap-2 rounded-card pb-1" aria-pressed={on}>
              <span className="relative block w-full">
                <span className={cx("block rounded-full transition-[box-shadow,padding] duration-300", on ? "p-1 shadow-[0_0_0_2px_var(--color-accent)]" : "p-0")}>
                  <Cover image={artistImage(a)} className="aspect-square w-full" rounded="rounded-full" kind="artist" />
                </span>
                {on && (
                  <span aria-hidden className="absolute right-0 top-0 grid h-7 w-7 animate-pop-in place-items-center rounded-full bg-accent text-on-accent">
                    <CheckIcon size={16} />
                  </span>
                )}
              </span>
              <span className="line-clamp-2 text-center text-sm font-semibold">{a.name}</span>
            </button>
          );
        })}
      </div>
      <div className="fixed inset-x-0 bottom-0 bg-gradient-to-t from-chrome via-chrome/90 to-transparent px-3 pb-[max(14px,env(safe-area-inset-bottom))] pt-10">
        <Plate float className="mx-auto flex max-w-md items-center gap-4 rounded-sheet p-3 pl-5">
          <p aria-live="polite" className="flex min-w-0 flex-1 items-baseline gap-2">
            <span className="num text-4xl">{picked.length}</span>
            <span className="text-[13px] text-subdued">picked</span>
          </p>
          <Button size="sm" onClick={() => done(true)} disabled={busy}>
            Skip for now
          </Button>
          <Button variant="primary" disabled={busy || picked.length < 1} onClick={() => done()}>
            {picked.length >= 3 ? "Continue" : `Pick ${3 - picked.length} more`}
          </Button>
        </Plate>
      </div>
    </main>
  );
}

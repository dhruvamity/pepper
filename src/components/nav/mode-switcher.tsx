"use client";

import Link from "next/link";
import { useAppMode } from "@/lib/client/mode";
import { Logo, PepperGlyph, PlanetIcon } from "../icons";
import { cx } from "../kit/cx";
import { Segmented } from "../kit/segmented";

const MODES = [
  { value: "pepper", label: "Pepper", icon: <PepperGlyph size={15} /> },
  { value: "salt", label: "Salt", icon: <PlanetIcon size={15} filled /> },
] as const;

/** The Pepper and Salt switch, always visible and reachable by keyboard and touch. */
export function ModeControl({ className }: { className?: string }) {
  const { mode, setMode } = useAppMode();
  return <Segmented label="Pepper or Salt" options={MODES} value={mode} onChange={setMode} size="sm" fill className={cx(className)} />;
}

export function ModeSwitcher() {
  const salt = useAppMode((s) => s.mode === "salt");
  return (
    <div className="mb-5 flex flex-col gap-4 px-4">
      <Link href="/" className="w-fit px-2 text-2xl">
        {salt ? (
          <span className="inline-flex items-center gap-2 font-display font-semibold tracking-tight">
            <span className="grid h-[1.6em] w-[1.6em] place-items-center rounded-full bg-accent text-on-accent">
              <PlanetIcon filled className="h-[1.05em] w-[1.05em]" />
            </span>
            Salt
          </span>
        ) : (
          <Logo />
        )}
      </Link>
      <ModeControl />
    </div>
  );
}

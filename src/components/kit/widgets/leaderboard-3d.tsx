import Link from "next/link";
import type { ReactNode } from "react";
import { ArtistIcon, CrownIcon } from "../../icons";
import { mix } from "../color";
import { cx } from "../cx";
import { Plate } from "../plate";

/** From the Components kit's Leaderboard 3D, fed with real rankings. */
export const meta = {
  id: "social-leaderboard-3d",
  name: "Leaderboard 3D",
  description: "A lit podium for the top three, with places four to six listed below.",
  notes: [
    "The period switcher and the pinned “you” row are left out: Pepper ranks your own artists over one period.",
    "The list reads first to third; only the drawing puts first in the middle.",
  ],
} as const;

export interface PodiumEntry {
  id: string;
  name: string;
  score: number;
  /** Square artwork; it is clipped to a circle. */
  art: ReactNode;
  href: string;
}

const HEIGHTS = [96, 68, 50];
const TONES = [100, 66, 46];
/** Second, first, third across the stage. */
const PLACE = [2, 1, 3];

export function Leaderboard3D({ title, entries, unit, className }: { title: string; entries: PodiumEntry[]; /** Plural: "plays". */ unit: string; className?: string }) {
  const podium = entries.slice(0, 3);
  const rest = entries.slice(3, 6);
  const best = Math.max(1, ...entries.map((e) => e.score));
  const score = (v: number) => `${v} ${v === 1 ? unit.replace(/s$/, "") : unit}`;
  return (
    <Plate as="section" hue="var(--color-accent)" glow={0.16} className={cx("p-5", className)}>
      <div className="flex items-center gap-2">
        <CrownIcon size={20} className="text-accent" />
        <h2 className="text-[15px] font-semibold">{title}</h2>
      </div>
      {podium.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-10 text-center text-[13px] text-subdued">
          <ArtistIcon size={28} />
          No ranking yet. Play a few songs.
        </div>
      ) : (
        <>
          <ol className="mt-4 flex min-h-[252px] items-end justify-center gap-2">
            {podium.map((entry, rank) => {
              const face = mix("var(--color-accent)", TONES[rank], "var(--color-highlight)");
              return (
                <li key={entry.id} className="w-[30%] max-w-[124px]" style={{ order: PLACE[rank] }}>
                  <Link href={entry.href} className="ow-tap flex flex-col items-center rounded-control pt-1 text-center">
                    <span className="sr-only">Number {rank + 1}: </span>
                    {rank === 0 && <CrownIcon size={18} className="mb-1 text-accent" />}
                    <span className={cx("block overflow-hidden rounded-full ring-2", rank === 0 ? "h-[50px] w-[50px] ring-accent" : "h-10 w-10 ring-tick")}>{entry.art}</span>
                    <span className="mt-2 block w-full truncate px-1 text-[12.5px] font-semibold">{entry.name}</span>
                    <span className="meta block text-[11.5px] text-subdued">{score(entry.score)}</span>
                    <span aria-hidden="true" className="mt-4 block w-full origin-bottom animate-rise" style={{ animationDelay: `${(2 - rank) * 90}ms` }}>
                      <span className="block h-3.5 origin-bottom rounded-t-[4px]" style={{ backgroundColor: mix(face, 78, "white"), transform: "perspective(140px) rotateX(56deg)" }} />
                      <span className="flex justify-center pt-2.5" style={{ height: HEIGHTS[rank], backgroundImage: `linear-gradient(180deg, ${face}, ${mix(face, 55, "var(--color-surface)")})` }}>
                        <span className={cx("num text-[30px]", rank === 0 ? "text-on-accent" : "text-essential")}>{rank + 1}</span>
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ol>
          <div aria-hidden className="relative h-3">
            <div className="absolute inset-x-6 -top-2 h-5 rounded-[50%] blur-md" style={{ backgroundColor: mix("var(--color-accent)", 35) }} />
            <div className="absolute inset-x-0 top-1 h-1.5" style={{ backgroundImage: "repeating-linear-gradient(90deg, var(--color-tick) 0 1px, transparent 1px 7px)" }} />
          </div>
        </>
      )}
      {rest.length > 0 && (
        <ol start={4} className="mt-3 space-y-0.5">
          {rest.map((entry, i) => (
            <li key={entry.id}>
              <Link href={entry.href} className="ow-tap grid grid-cols-[22px_32px_minmax(0,1fr)_auto] items-center gap-3 rounded-control px-1 py-2">
                <span className="meta text-center text-xs text-subdued">{i + 4}</span>
                <span className="block h-8 w-8 overflow-hidden rounded-full">{entry.art}</span>
                <span className="min-w-0">
                  <span className="block truncate text-[13px] font-semibold">{entry.name}</span>
                  <span aria-hidden className="mt-1 block h-1 overflow-hidden rounded-full bg-well">
                    <span className="block h-full rounded-full bg-accent" style={{ width: `${Math.max(4, (entry.score / best) * 100)}%` }} />
                  </span>
                </span>
                <span className="meta text-xs text-subdued">{score(entry.score)}</span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </Plate>
  );
}

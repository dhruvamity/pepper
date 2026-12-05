"use client";

import { useState } from "react";
import { PauseIcon, PepperGlyph, PlayIcon } from "../../icons";
import { Button } from "../button";
import { mix } from "../color";
import { cx } from "../cx";

/** The turntable from the Interactive Web sections' Vinyl hero, without its audio, sleeve art or tour copy. */
export const meta = {
  id: "sections-vinyl",
  name: "Vinyl",
  description: "A turntable on a page tinted by the record: press play and the arm swings in and the platter spins.",
  notes: [
    "Silent, and drawn entirely in CSS: nobody is signed in on the login screen, so there is no cover art or audio to use.",
    "Under reduced motion it stays a still frame; only the arm and light change.",
  ],
} as const;

/** Percentages of the deck, whose box is 100 wide by 78 tall. */
export function Vinyl({ className }: { className?: string }) {
  const [on, setOn] = useState(false);
  const groove = mix("white", 7, "black");
  return (
    <div className={cx("flex flex-col items-center gap-4", className)}>
      <div aria-hidden className="relative aspect-[100/78] w-full rounded-[18px] shadow-float shadow-rim" style={{ backgroundImage: `linear-gradient(150deg, ${mix("white", 14, "var(--color-elevated)")}, var(--color-surface) 55%, var(--color-chrome))` }}>
        {/* Platter, record and label */}
        <div className="absolute left-[8%] top-[6%] aspect-square w-[68%] rounded-full p-[1.1%]" style={{ backgroundImage: `repeating-conic-gradient(${mix("white", 55, "black")} 0 1.2deg, ${mix("white", 18, "black")} 1.2deg 3deg)` }}>
          <div
            className="relative h-full w-full rounded-full motion-safe:animate-[spin_1.8s_linear_infinite]"
            style={{ animationPlayState: on ? "running" : "paused", backgroundImage: `repeating-radial-gradient(circle, black 0 1px, ${groove} 1px 2px, black 2px 3px)` }}
          >
            <div className="absolute inset-0 rounded-full" style={{ backgroundImage: `conic-gradient(from 20deg, transparent 0deg, ${mix("white", 15)} 18deg, transparent 40deg, transparent 180deg, ${mix("white", 10)} 200deg, transparent 225deg)` }} />
            <div className="absolute inset-[31%] grid place-items-center rounded-full bg-accent text-on-accent" style={{ boxShadow: `0 0 0 2px ${mix("black", 55)}` }}>
              <PepperGlyph className="h-[44%] w-[44%] -translate-y-[28%]" />
              <span className="absolute bottom-[16%] font-mono text-[8px] tracking-[0.14em]">SIDE A</span>
            </div>
          </div>
          <span className="absolute left-1/2 top-1/2 h-[2.6%] w-[2.6%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-essential" />
        </div>
        {/* Tonearm: parked beside the record, swung over it while playing. */}
        <div className="absolute left-[86%] top-[16%] transition-transform duration-700 ease-[cubic-bezier(0.65,0,0.25,1)] motion-reduce:transition-none" style={{ transformOrigin: "0 0", transform: `rotate(${on ? 33 : 4}deg)`, width: 0, height: "58%" }}>
          <span className="absolute -left-[3px] top-0 h-full w-1.5 rounded-full" style={{ backgroundImage: `linear-gradient(90deg, ${mix("white", 45, "black")}, white 45%, ${mix("white", 55, "black")})` }} />
          <span className="absolute -left-2 bottom-[-4%] h-[17%] w-4 rotate-[22deg] rounded-[3px]" style={{ backgroundColor: mix("white", 16, "black") }}>
            <span className="absolute -bottom-1 left-1/2 h-2 w-1 -translate-x-1/2 rounded-sm bg-accent" />
          </span>
        </div>
        <span className="absolute left-[86%] top-[16%] aspect-square w-[10%] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ backgroundImage: `radial-gradient(circle at 40% 35%, white, ${mix("white", 52, "black")} 55%, ${mix("white", 24, "black")})` }} />
        <span className={cx("absolute bottom-[8%] right-[7%] h-2 w-2 rounded-full transition-colors", on ? "bg-accent shadow-[0_0_10px_var(--color-accent)]" : "bg-sel")} />
      </div>
      <Button size="sm" variant="ghost" aria-pressed={on} onClick={() => setOn(!on)} icon={on ? <PauseIcon size={13} /> : <PlayIcon size={13} />}>
        {on ? "Stop the record" : "Spin the record"}
      </Button>
    </div>
  );
}

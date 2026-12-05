"use client";

import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { Deck, SIDES } from "@/lib/client/vinyl-audio";
import { PauseIcon, PepperGlyph, PlayIcon } from "../../icons";
import { Button } from "../button";
import { mix } from "../color";
import { cx } from "../cx";
import { Segmented } from "../segmented";

/** The turntable of the Interactive Web sections' Vinyl hero, on Pepper's login screen. */
export const meta = {
  id: "sections-vinyl",
  name: "Vinyl",
  description: "A turntable on a page tinted by the record's artwork: the record slides out of its sleeve, the arm swings in and a generated beat plays.",
  notes: [
    "Nothing plays until the button is pressed. Drag the record to scratch it, and switch between 33 and 45.",
    "The artwork is drawn from one hue, which also tints the page. The artist copy, tour dates, links and photos are left out.",
    "Under reduced motion the record is a still frame; sound and the arm still follow the button.",
  ],
} as const;

type Phase = "sleeve" | "playing" | "paused";

const ARM_REST = 2;
const ARM_START = 25;
const ARM_END = 41;
/** 33⅓ rpm in radians a second. */
const OMEGA = Math.PI * 2 * (100 / 3 / 60);
const BARS = 72;

/** Sleeve and label art: rings and a sun in the record's hue. */
const art = (hue: string): CSSProperties => ({
  backgroundColor: mix(hue, 55, "black"),
  backgroundImage: `radial-gradient(circle at 68% 32%, ${mix("white", 55, hue)} 0 11%, transparent 11.5%), repeating-radial-gradient(circle at 68% 32%, transparent 0 9%, ${mix("white", 16)} 9% 10%), linear-gradient(160deg, ${hue}, ${mix(hue, 25, "black")})`,
});

export function Vinyl({ hue = "var(--color-accent)", className }: { hue?: string; className?: string }) {
  const [phase, setPhase] = useState<Phase>("sleeve");
  const [fast, setFast] = useState(false);
  const [side, setSide] = useState(0);
  const [scratching, setScratching] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const disc = useRef<HTMLDivElement>(null);
  const arm = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const deck = useRef<Deck | null>(null);
  const wake = useRef<() => void>(() => {});
  // What the frame loop reads and eases, without re-rendering.
  const motion = useRef({ phase: "sleeve" as Phase, target: 0, speed: 0, angle: 0, arm: ARM_REST, time: 0, side: 0, landed: 0, drag: null as null | { angle: number; at: number; speed: number } });

  useEffect(() => {
    motion.current.phase = phase;
    motion.current.target = phase === "playing" ? (fast ? 1.35 : 1) : 0;
    wake.current();
  }, [phase, fast]);

  useEffect(() => {
    const m = motion.current;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let last = 0;
    const tick = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0.016;
      last = now;
      const down = m.phase === "playing" && now > m.landed;
      // Spin up quickly and brake slowly, like a direct-drive deck.
      if (m.drag) m.drag.speed *= Math.exp(-dt * 8);
      if (m.drag) m.speed = m.drag.speed;
      else {
        m.speed += (m.target - m.speed) * Math.min(1, dt * (m.target > m.speed ? 3.2 : 1.6));
        if (m.target === 0 && Math.abs(m.speed) < 0.002) m.speed = 0;
        m.angle += m.speed * OMEGA * dt;
      }
      if (disc.current) disc.current.style.transform = still.matches ? "" : `rotate(${m.angle.toFixed(4)}rad)`;
      if (down && !m.drag) {
        m.time += dt * Math.max(0, m.speed);
        if (m.time >= SIDES[m.side].length) {
          m.time = 0;
          m.side = (m.side + 1) % SIDES.length;
          setSide(m.side);
          deck.current?.setTrack(SIDES[m.side]);
        }
      }
      const armTarget = m.phase === "playing" ? ARM_START + (m.time / SIDES[m.side].length) * (ARM_END - ARM_START) : ARM_REST;
      m.arm += (armTarget - m.arm) * (still.matches ? 1 : Math.min(1, dt * 3.5));
      if (arm.current) arm.current.style.transform = `rotate(${m.arm.toFixed(3)}deg)`;
      deck.current?.setSpeed(down || m.drag ? m.speed : 0, m.drag ? Math.min(1, Math.abs(m.speed - 1) * 0.6) : 0);
      draw();
      const resting = !m.drag && m.speed === 0 && m.target === 0 && Math.abs(m.arm - armTarget) < 0.05;
      if (resting) {
        frame = 0;
        last = 0;
      } else frame = requestAnimationFrame(tick);
    };
    // The halo and the ring of bars around the record follow the sound.
    const draw = () => {
      const node = canvas.current;
      const context = node?.getContext("2d");
      if (!node || !context || !deck.current) return;
      root.current?.style.setProperty("--level", deck.current.level().toFixed(3));
      const size = node.clientWidth;
      if (node.width !== Math.round(size * 2)) node.width = node.height = Math.round(size * 2);
      context.setTransform(2, 0, 0, 2, 0, 0);
      context.clearRect(0, 0, size, size);
      if (still.matches) return;
      const bins = deck.current.spectrum();
      const radius = size * 0.405;
      context.strokeStyle = getComputedStyle(node).color;
      context.lineCap = "round";
      context.lineWidth = 2;
      for (let i = 0; i < BARS; i++) {
        const v = bins[Math.floor((i < BARS / 2 ? i : BARS - i) * 0.9) + 1] / 255;
        if (v < 0.04) continue;
        const angle = (i / BARS) * Math.PI * 2 - Math.PI / 2;
        const reach = radius + 4 + v * radius * 0.16;
        context.globalAlpha = 0.25 + v * 0.75;
        context.beginPath();
        context.moveTo(size / 2 + Math.cos(angle) * (radius + 4), size / 2 + Math.sin(angle) * (radius + 4));
        context.lineTo(size / 2 + Math.cos(angle) * reach, size / 2 + Math.sin(angle) * reach);
        context.stroke();
      }
      context.globalAlpha = 1;
    };
    wake.current = () => {
      if (!frame) frame = requestAnimationFrame(tick);
    };
    return () => {
      cancelAnimationFrame(frame);
      wake.current = () => {};
      deck.current?.dispose();
      deck.current = null;
    };
  }, []);

  /** The audio graph is made on the first touch, as browsers require. Without WebAudio the deck stays silent. */
  const ensureDeck = () => {
    if (!deck.current) {
      try {
        deck.current = new Deck(SIDES[motion.current.side]);
      } catch {
        deck.current = null;
      }
    }
    return deck.current;
  };

  const toggle = () => {
    const audio = ensureDeck();
    if (phase === "playing") {
      setPhase("paused");
      audio?.stop();
      return;
    }
    // From the sleeve the record first slides onto the platter, then the needle drops.
    const wait = phase === "sleeve" ? 1200 : 500;
    motion.current.landed = performance.now() + wait;
    setPhase("playing");
    audio?.start();
    window.setTimeout(() => deck.current?.setTrack(SIDES[motion.current.side]), wait);
  };

  const angleAt = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return Math.atan2(e.clientY - (box.top + box.height / 2), e.clientX - (box.left + box.width / 2));
  };
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    if (phase === "sleeve" || e.button !== 0) return;
    ensureDeck();
    e.currentTarget.setPointerCapture(e.pointerId);
    motion.current.drag = { angle: angleAt(e), at: performance.now(), speed: motion.current.speed };
    setScratching(true);
    wake.current();
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const drag = motion.current.drag;
    if (!drag) return;
    const angle = angleAt(e);
    let turned = angle - drag.angle;
    if (turned > Math.PI) turned -= Math.PI * 2;
    if (turned < -Math.PI) turned += Math.PI * 2;
    const now = performance.now();
    drag.speed = Math.max(-4, Math.min(4, turned / Math.max(0.008, (now - drag.at) / 1000) / OMEGA));
    drag.angle = angle;
    drag.at = now;
    motion.current.angle += turned;
  };
  const onUp = () => {
    motion.current.drag = null;
    setScratching(false);
    wake.current();
  };

  const out = phase !== "sleeve";
  const groove = mix("white", 7, "black");

  return (
    <div ref={root} className={cx("flex flex-col items-center gap-3", className)} style={{ "--level": 0 } as CSSProperties}>
      <div className="relative aspect-[100/78] w-[86%] self-end">
        <div aria-hidden className="pointer-events-none absolute -inset-[12%] rounded-full blur-2xl" style={{ backgroundImage: `radial-gradient(closest-side, ${mix(hue, 70)}, transparent)`, opacity: "calc(0.18 + var(--level) * 0.8)" }} />
        {/* The sleeve waits over the record, then leans back behind the deck. */}
        <div
          aria-hidden
          className={cx("absolute top-[12%] aspect-square w-[58%] rounded-[4px] shadow-float transition-transform duration-[1200ms] ease-[cubic-bezier(0.65,0,0.25,1)] motion-reduce:transition-none", out ? "z-0 -translate-x-[8%] -translate-y-[18%] -rotate-12 scale-90" : "z-30 -rotate-[4deg]")}
          style={{ ...art(hue), left: "-18%" }}
        >
          <span className="absolute bottom-[7%] left-[7%] font-display text-[11px] font-semibold uppercase leading-tight tracking-[0.14em] text-white">Pepper<br />Side {side ? "B" : "A"}</span>
        </div>
        <div aria-hidden className="absolute inset-0 z-10 rounded-[18px] shadow-float shadow-rim" style={{ backgroundImage: `linear-gradient(150deg, ${mix("white", 14, "var(--color-elevated)")}, var(--color-surface) 55%, var(--color-chrome))` }} />
        <div aria-hidden className="absolute left-[8%] top-[6%] z-10 aspect-square w-[68%] rounded-full p-[1.1%]" style={{ backgroundImage: `repeating-conic-gradient(${mix("white", 55, "black")} 0 1.2deg, ${mix("white", 18, "black")} 1.2deg 3deg)` }}>
          <div className="h-full w-full rounded-full" style={{ backgroundColor: mix("white", 8, "black") }} />
        </div>
        <canvas ref={canvas} aria-hidden className="pointer-events-none absolute left-[-4%] top-[-9.4%] z-10 aspect-square w-[92%]" style={{ color: hue }} />
        <div
          role="img"
          aria-label={out ? "The record on the platter; drag it to scratch" : "The record, still in its sleeve"}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          className={cx("absolute left-[9%] top-[7.3%] z-20 aspect-square w-[66%] touch-none rounded-full transition-transform duration-[1200ms] ease-[cubic-bezier(0.65,0,0.25,1)] motion-reduce:transition-none", out ? (scratching ? "cursor-grabbing" : "cursor-grab") : "-translate-x-[34%]")}
        >
          <div ref={disc} className="absolute inset-0 rounded-full" style={{ backgroundImage: `repeating-radial-gradient(circle, black 0 1px, ${groove} 1px 2px, black 2px 3px)` }}>
            <div className="absolute inset-[31%] grid place-items-center rounded-full text-white" style={{ ...art(hue), boxShadow: `0 0 0 2px ${mix("black", 55)}` }}>
              <PepperGlyph className="h-[42%] w-[42%] -translate-y-[26%]" />
              <span className="absolute bottom-[16%] font-mono text-[8px] tracking-[0.14em]">33⅓</span>
            </div>
          </div>
          <div className="pointer-events-none absolute inset-0 rounded-full" style={{ backgroundImage: `conic-gradient(from 20deg, transparent 0deg, ${mix("white", 15)} 18deg, transparent 40deg, transparent 180deg, ${mix("white", 10)} 200deg, transparent 225deg)` }} />
          <span className="absolute left-1/2 top-1/2 h-[2.6%] w-[2.6%] -translate-x-1/2 -translate-y-1/2 rounded-full bg-essential" />
        </div>
        <div ref={arm} aria-hidden className="pointer-events-none absolute left-[86%] top-[16%] z-30 h-[58%] w-0" style={{ transformOrigin: "0 0", transform: `rotate(${ARM_REST}deg)` }}>
          <span className="absolute -left-[3px] top-0 h-full w-1.5 rounded-full" style={{ backgroundImage: `linear-gradient(90deg, ${mix("white", 45, "black")}, white 45%, ${mix("white", 55, "black")})` }} />
          <span className="absolute -left-2 bottom-[-4%] h-[17%] w-4 rotate-[22deg] rounded-[3px]" style={{ backgroundColor: mix("white", 16, "black") }}>
            <span className="absolute -bottom-1 left-1/2 h-2 w-1 -translate-x-1/2 rounded-sm bg-accent" />
          </span>
        </div>
        <span aria-hidden className="absolute left-[86%] top-[16%] z-30 aspect-square w-[10%] -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ backgroundImage: `radial-gradient(circle at 40% 35%, white, ${mix("white", 52, "black")} 55%, ${mix("white", 24, "black")})` }} />
        <span aria-hidden className={cx("absolute bottom-[8%] right-[7%] z-10 h-2 w-2 rounded-full transition-colors", phase === "playing" ? "bg-accent shadow-[0_0_10px_var(--color-accent)]" : "bg-sel")} />
      </div>
      <div className="flex flex-wrap items-center justify-center gap-2">
        <Button size="sm" variant="ghost" aria-pressed={phase === "playing"} onClick={toggle} icon={phase === "playing" ? <PauseIcon size={13} /> : <PlayIcon size={13} />}>
          {phase === "playing" ? "Pause the record" : "Play the record"}
        </Button>
        <Segmented
          size="sm"
          label="Speed"
          options={[
            { value: "33", label: "33" },
            { value: "45", label: "45" },
          ]}
          value={fast ? "45" : "33"}
          onChange={(v) => setFast(v === "45")}
        />
      </div>
      <p className="text-center text-xs text-subdued" aria-live="polite">
        {out ? `A generated beat, side ${side ? "B" : "A"}. Drag the record to scratch it.` : "Press play to take the record out."}
      </p>
    </div>
  );
}

"use client";

import { useRef, useState, type ReactNode } from "react";
import { DismissIcon } from "../../icons";
import { Button } from "../button";
import { mix } from "../color";
import { cx } from "../cx";
import { Plate } from "../plate";

/** From the Components kit's Promo Cards: announcements as lit plates that swipe away. */
export const meta = {
  id: "notifications-promo-cards",
  name: "Promo Cards",
  description: "Announcement cards as lit plates, the first glowing brightest, with swipe-to-dismiss, spring-back and a close button.",
  notes: [
    "Swipe past about 110 px to dismiss; a shorter swipe springs back. Keyboard users press the close button.",
    "The caller remembers what was dismissed, so nothing is offered back.",
  ],
} as const;

export interface Promo {
  id: string;
  title: string;
  body?: string;
  eyebrow?: string;
  cta?: string;
  onAction?: () => void;
  icon: ReactNode;
}

const SWIPE = 110;

function Card({ promo, lead, onDismiss }: { promo: Promo; lead: boolean; onDismiss: () => void }) {
  const [dx, setDx] = useState(0);
  const [dragging, setDragging] = useState(false);
  const start = useRef(0);
  const end = (commit: boolean) => {
    if (!dragging) return;
    setDragging(false);
    if (commit && Math.abs(dx) > SWIPE) onDismiss();
    else setDx(0);
  };
  return (
    <li
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest("button")) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        start.current = e.clientX;
        setDragging(true);
      }}
      onPointerMove={(e) => dragging && setDx(e.clientX - start.current)}
      onPointerUp={() => end(true)}
      onPointerCancel={() => end(false)}
      className={cx("min-w-0 touch-pan-y select-none", !dragging && "transition-[transform,opacity] duration-300 motion-reduce:transition-none")}
      style={{ transform: `translateX(${dx}px) rotate(${dx / 60}deg)`, opacity: 1 - Math.min(0.6, Math.abs(dx) / 420) }}
    >
      <Plate hue="var(--color-accent)" glow={lead ? 0.42 : 0.16} className="flex h-full items-start gap-3.5 p-4">
        <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-accent" style={{ backgroundColor: mix("var(--color-accent)", 16) }}>
          {promo.icon}
        </span>
        <div className="min-w-0 flex-1">
          {promo.eyebrow && <p className="eyebrow mb-1 text-accent!">{promo.eyebrow}</p>}
          <h2 className="font-sans text-[15px] font-semibold">{promo.title}</h2>
          {promo.body && <p className="mt-1 text-[13px] text-essential/75">{promo.body}</p>}
          {promo.cta && (
            <Button size="sm" variant={lead ? "primary" : "neutral"} onClick={promo.onAction} className="mt-3">
              {promo.cta}
            </Button>
          )}
        </div>
        <button type="button" aria-label={`Dismiss ${promo.title}`} onClick={onDismiss} className="ow-tap -mr-1 -mt-1 grid h-8 w-8 shrink-0 place-items-center rounded-full text-subdued">
          <DismissIcon size={12} />
        </button>
      </Plate>
    </li>
  );
}

export function PromoCards({ promos, onDismiss, className }: { promos: Promo[]; onDismiss: (id: string) => void; className?: string }) {
  if (!promos.length) return null;
  return (
    <ul aria-label="Announcements" className={cx("grid gap-3", promos.length > 1 && "lg:grid-cols-2", className)}>
      {promos.map((promo, i) => (
        <Card key={promo.id} promo={promo} lead={i === 0} onDismiss={() => onDismiss(promo.id)} />
      ))}
    </ul>
  );
}

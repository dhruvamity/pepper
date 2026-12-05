"use client";

import type { ReactNode } from "react";
import { cx } from "../cx";

/** From the Components kit's Pill Toggles: the toggle pills, without the demo's sliders and recorder. */
export const meta = {
  id: "controls-pill-toggles",
  name: "Pill Toggles",
  description: "A row of pill switches that fill with the accent when on.",
  notes: ["Brightness and volume pills are left out: Pepper has no brightness, and volume has its own slider.", "Each pill is a button with aria-pressed."],
} as const;

export interface PillToggle {
  id: string;
  label: string;
  icon: ReactNode;
  pressed: boolean;
  onToggle: () => void;
  disabled?: boolean;
}

export function PillToggles({ items, label, className }: { items: PillToggle[]; label: string; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cx("flex gap-2", className)}>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-pressed={item.pressed}
          disabled={item.disabled}
          onClick={item.onToggle}
          className={cx(
            "ow-tap flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-full px-3 text-[13px] font-semibold transition-colors disabled:opacity-40",
            item.pressed ? "bg-accent text-on-accent" : "bg-well text-essential shadow-[inset_0_0_0_1px_var(--color-hair)]",
          )}
        >
          <span aria-hidden className="grid shrink-0 place-items-center">
            {item.icon}
          </span>
          <span className="truncate">{item.label}</span>
        </button>
      ))}
    </div>
  );
}

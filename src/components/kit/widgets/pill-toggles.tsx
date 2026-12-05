"use client";

import type { ReactNode } from "react";
import { cx } from "../cx";

/** From the Components kit's Pill Toggles: the toggle pills, without the demo's sliders and recorder. */
export const meta = {
  id: "controls-pill-toggles",
  name: "Pill Toggles",
  description: "A row of pill switches that fill with the accent when on.",
  notes: [
    "Brightness and volume pills are left out: Pepper has no brightness, and volume has its own slider.",
    "Each pill is a button with aria-pressed; with control \"checkbox\" it is a real checkbox wearing the pill.",
  ],
} as const;

export interface PillToggle {
  id: string;
  label: string;
  icon: ReactNode;
  pressed: boolean;
  onToggle: () => void;
  disabled?: boolean;
  /** Spoken name, when it should say more than the visible label. */
  ariaLabel?: string;
}

const pill = (on: boolean) =>
  cx(
    "ow-tap flex h-12 min-w-0 flex-1 items-center justify-center gap-2 rounded-full px-4 text-[13px] font-semibold transition-colors",
    on ? "bg-accent text-on-accent" : "bg-well text-essential shadow-[inset_0_0_0_1px_var(--color-hair)]",
  );

export function PillToggles({ items, label, control = "button", className }: { items: PillToggle[]; label: string; control?: "button" | "checkbox"; className?: string }) {
  return (
    <div role="group" aria-label={label} className={cx("flex gap-2", className)}>
      {items.map((item) => {
        const body = (
          <>
            <span aria-hidden className="grid shrink-0 place-items-center">
              {item.icon}
            </span>
            <span className="truncate">{item.label}</span>
          </>
        );
        return control === "checkbox" ? (
          <label key={item.id} className={cx(pill(item.pressed), "has-disabled:opacity-40")}>
            <input
              type="checkbox"
              checked={item.pressed}
              disabled={item.disabled}
              onChange={item.onToggle}
              aria-label={item.ariaLabel ?? item.label}
              className="absolute inset-0 z-10 cursor-pointer appearance-none rounded-full disabled:cursor-default"
            />
            {body}
          </label>
        ) : (
          <button key={item.id} type="button" aria-pressed={item.pressed} aria-label={item.ariaLabel} disabled={item.disabled} onClick={item.onToggle} className={cx(pill(item.pressed), "disabled:opacity-40")}>
            {body}
          </button>
        );
      })}
    </div>
  );
}

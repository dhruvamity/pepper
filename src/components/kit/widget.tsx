import type { CSSProperties, ReactNode } from "react";
import { mix } from "./color";
import { cx } from "./cx";

/** Pieces the kit's data widgets share: a header row, a status chip and the ruled track. */

export type Tone = "accent" | "success" | "warning" | "danger" | "quiet";

export const TONE: Record<Tone, string> = {
  accent: "var(--color-accent)",
  success: "var(--color-success)",
  warning: "var(--color-warning)",
  danger: "var(--color-danger)",
  quiet: "var(--color-subdued)",
};

export function WidgetHead({ icon, title, sub, right }: { icon?: ReactNode; title: ReactNode; sub?: ReactNode; right?: ReactNode }) {
  return (
    <div>
      <div className="flex min-h-7 flex-wrap items-center gap-x-2.5 gap-y-2">
        {icon && <span className="flex shrink-0 text-accent">{icon}</span>}
        <h2 className="min-w-0 truncate text-[15px] font-semibold">{title}</h2>
        {right && <div className="ml-auto flex shrink-0 items-center gap-2">{right}</div>}
      </div>
      {sub && <p className="mt-1 text-xs text-subdued">{sub}</p>}
    </div>
  );
}

export function Chip({ tone = "quiet", icon, children, className }: { tone?: Tone; icon?: ReactNode; children: ReactNode; className?: string }) {
  const hue = TONE[tone];
  return (
    <span
      className={cx("inline-flex h-[26px] items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold", className)}
      style={{ color: tone === "quiet" ? "var(--color-subdued)" : hue, backgroundColor: mix(hue, 14), boxShadow: `inset 0 0 0 1px ${mix(hue, 24)}` }}
    >
      {icon}
      {children}
    </span>
  );
}

/** A solid fill over a tick ruler. Decoration: say the value in text beside it, or wrap it in a meter. */
export function Ruler({ value, hue = "var(--color-accent)", height = 8, className }: { /** 0 to 1. */ value: number; hue?: string; height?: number; className?: string }) {
  const share = Math.min(1, Math.max(0, value || 0));
  return (
    <div aria-hidden className={cx("relative overflow-hidden rounded-full", className)} style={{ height, backgroundImage: "repeating-linear-gradient(90deg, var(--color-tick) 0 2px, transparent 2px 6px)" }}>
      <div
        className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-700"
        style={{ width: `${share * 100}%`, backgroundImage: `linear-gradient(90deg, ${mix(hue, 55, "var(--color-surface)")}, ${hue})`, boxShadow: `0 0 18px -3px ${mix(hue, 75)}` } as CSSProperties}
      />
    </div>
  );
}

import { cx } from "./cx";

/** A labelled value in mono, with a bar when it is a share of something. */
export function Meter({ label, value, share, hue = "var(--color-accent)", className }: { label: React.ReactNode; value: React.ReactNode; /** 0 to 1. */ share?: number; hue?: string; className?: string }) {
  return (
    <div className={cx("min-w-0", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="eyebrow truncate">{label}</span>
        <span className="meta shrink-0 text-xs text-essential">{value}</span>
      </div>
      {share !== undefined && (
        <div aria-hidden className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-well shadow-[inset_0_0_0_1px_var(--color-hair)]">
          <div className="h-full rounded-full" style={{ width: `${Math.round(Math.min(1, Math.max(0, share)) * 100)}%`, backgroundColor: hue }} />
        </div>
      )}
    </div>
  );
}

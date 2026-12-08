"use client";

import { PauseIcon, PlayIcon } from "../icons";
import { cx } from "../kit/cx";

const SIZES = { sm: ["h-play-sm w-play-sm", 18], md: ["h-play-md w-play-md", 21], lg: ["h-play-lg w-play-lg", 24] } as const;

/** The round Play button: the accent with a dark glyph. */
export function PlayButton({
  playing,
  onClick,
  size = "lg",
  className = "",
  label,
}: {
  playing?: boolean;
  onClick: (e: React.MouseEvent) => void;
  size?: keyof typeof SIZES;
  className?: string;
  label?: string;
}) {
  const [box, glyph] = SIZES[size];
  return (
    <button
      type="button"
      data-ow-hover="off"
      onClick={(e) => {
        e.stopPropagation();
        e.preventDefault();
        onClick(e);
      }}
      aria-label={label ?? (playing ? "Pause" : "Play")}
      className={cx("ow-press flex shrink-0 items-center justify-center rounded-full bg-accent text-on-accent shadow-float hover:bg-accent-hover active:bg-accent-press", box, className)}
    >
      {playing ? <PauseIcon size={glyph} /> : <PlayIcon size={glyph} />}
    </button>
  );
}

export function IconButton({
  label,
  onClick,
  active,
  large,
  className,
  children,
  disabled,
  dot = true,
}: {
  label: string;
  onClick?: (e: React.MouseEvent) => void;
  active?: boolean;
  large?: boolean;
  className?: string;
  children: React.ReactNode;
  disabled?: boolean;
  /** The dot under an active toggle. Off where the icon itself shows the state, like a filled heart. */
  dot?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
      className={cx(
        "ow-tap relative inline-flex shrink-0 items-center justify-center rounded-full transition-colors disabled:opacity-40",
        large ? "h-12 min-w-12" : "h-8 min-w-8 px-1.5",
        active ? "text-accent" : "text-subdued hover:text-essential",
        className,
      )}
    >
      {children}
      {active && dot && <span aria-hidden className={cx("absolute left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-accent", large ? "bottom-1" : "bottom-0")} />}
    </button>
  );
}

"use client";

import Link from "next/link";
import { useRef, type KeyboardEvent, type ReactNode } from "react";
import { cx } from "./cx";

const track = "inline-flex max-w-full gap-0.5 overflow-x-auto rounded-full bg-well p-[3px] shadow-[inset_0_0_0_1px_var(--color-hair)] no-scrollbar";
const segment = (on: boolean, size: "sm" | "md", fill: boolean) =>
  cx(
    "ow-tap flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-semibold",
    size === "sm" ? "h-7 px-3 text-xs" : "h-9 px-4 text-[13px]",
    fill && "flex-1",
    on ? "bg-sel text-essential shadow-[inset_0_1px_0_rgb(255_255_255/0.08)]" : "text-subdued",
  );

export interface Segment<T extends string> {
  value: T;
  label: ReactNode;
  icon?: ReactNode;
}

/** The kit's segmented radio group. Arrow keys move the choice, as with native radios. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
  size = "md",
  fill = false,
  className,
}: {
  options: readonly Segment<T>[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  size?: "sm" | "md";
  fill?: boolean;
  className?: string;
}) {
  const group = useRef<HTMLDivElement>(null);
  const onKeyDown = (event: KeyboardEvent) => {
    const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const at = options.findIndex((o) => o.value === value);
    const next = (at + step + options.length) % options.length;
    onChange(options[next].value);
    group.current?.querySelectorAll<HTMLButtonElement>("[role=radio]")[next]?.focus();
  };
  const selected = options.some((o) => o.value === value);
  return (
    <div ref={group} role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className={cx(track, fill && "flex w-full", className)}>
      {options.map((option, i) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on || (!selected && i === 0) ? 0 : -1}
            onClick={() => onChange(option.value)}
            className={segment(on, size, fill)}
          >
            {option.icon}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

/** The same control for moving between pages. */
export function SegmentedLinks({ items, current, label, className }: { items: readonly { href: string; label: ReactNode; icon?: ReactNode }[]; current: string; label: string; className?: string }) {
  return (
    <nav aria-label={label} className={cx(track, className)}>
      {items.map((item) => (
        <Link key={item.href} href={item.href} aria-current={item.href === current ? "page" : undefined} className={segment(item.href === current, "md", false)}>
          {item.icon}
          {item.label}
        </Link>
      ))}
    </nav>
  );
}

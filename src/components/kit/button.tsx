import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";

export type ButtonVariant = "primary" | "neutral" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const VARIANTS: Record<ButtonVariant, string> = {
  // One primary button per screen: it is the only one that spends the accent.
  primary: "bg-accent text-on-accent",
  neutral: "bg-sel text-essential shadow-rim",
  ghost: "text-essential shadow-[inset_0_0_0_1px_var(--color-tick)]",
  danger: "bg-danger/15 text-danger shadow-[inset_0_0_0_1px_color-mix(in_oklab,var(--color-danger)_35%,transparent)]",
};

const SIZES: Record<ButtonSize, string> = {
  sm: "h-8 gap-1.5 px-3.5 text-[13px]",
  md: "h-10 gap-2 px-5 text-sm",
  lg: "h-12 gap-2 px-7 text-base",
};

/** Button styling for elements that must stay something else, such as a Next.js Link. */
export function buttonClass({ variant = "neutral", size = "md", block = false, className }: { variant?: ButtonVariant; size?: ButtonSize; block?: boolean; className?: string } = {}) {
  return cx(
    "ow-tap inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-full font-semibold transition-transform active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45",
    VARIANTS[variant],
    SIZES[size],
    block && "w-full",
    className,
  );
}

export function Button({
  variant,
  size,
  block,
  icon,
  className,
  children,
  type = "button",
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: ButtonVariant; size?: ButtonSize; block?: boolean; icon?: ReactNode }) {
  return (
    <button type={type} className={buttonClass({ variant, size, block, className })} {...rest}>
      {icon}
      {children}
    </button>
  );
}

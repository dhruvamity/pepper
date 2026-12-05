import type { HTMLAttributes } from "react";
import { cx } from "./cx";

export type TextProps = HTMLAttributes<HTMLElement> & { as?: "span" | "div" | "p" | "h2" | "h3" | "dt" };

/** Eyebrow label: 11px uppercase with wide tracking. */
export function Label({ as: Tag = "div", className, ...rest }: TextProps) {
  return <Tag className={cx("eyebrow", className)} {...rest} />;
}

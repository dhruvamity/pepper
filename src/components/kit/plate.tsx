import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { cx } from "./cx";

/**
 * The kit's surface: a top-lit gradient with an inset rim, optionally glowing in a hue and grained.
 * Keep glow and grain to hero surfaces, the dock and sheets; they cost GPU time on older phones.
 */
export function Plate({
  as: Tag = "div",
  hue,
  glow = 0.3,
  grain = false,
  float = false,
  className,
  style,
  children,
  ...rest
}: HTMLAttributes<HTMLElement> & {
  as?: "div" | "section" | "article" | "li" | "aside";
  /** Any CSS colour. Without it the plate stays quiet. */
  hue?: string;
  /** Strength of the hue glow, 0 to 1. */
  glow?: number;
  grain?: boolean;
  /** Floating layers get a drop shadow; cards keep only the rim. */
  float?: boolean;
  style?: CSSProperties;
  children?: ReactNode;
}) {
  return (
    <Tag className={cx("ow-plate", float && "shadow-float", className)} style={style} {...rest}>
      {hue && <div aria-hidden className="ow-glow" style={{ "--glow": hue, opacity: glow } as CSSProperties} />}
      {grain && <div aria-hidden className="ow-grain" />}
      {children}
    </Tag>
  );
}

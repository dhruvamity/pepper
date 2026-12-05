import type { HTMLAttributes } from "react";
import { cx } from "./cx";

type Props = HTMLAttributes<HTMLElement> & { as?: "span" | "div" | "p" | "h2" | "h3" | "dt" };

/** Eyebrow label: 11px uppercase with wide tracking. */
export function Label({ as: Tag = "div", className, ...rest }: Props) {
  return <Tag className={cx("eyebrow", className)} {...rest} />;
}

/** Display numeral with tabular figures. */
export function Num({ as: Tag = "span", className, ...rest }: Props) {
  return <Tag className={cx("num", className)} {...rest} />;
}

/** Technical metadata in the mono face: durations, timestamps, tempo, sizes, IDs. */
export function Meta({ as: Tag = "span", className, ...rest }: Props) {
  return <Tag className={cx("meta", className)} {...rest} />;
}

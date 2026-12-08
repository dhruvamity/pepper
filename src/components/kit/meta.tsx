import { cx } from "./cx";
import type { TextProps } from "./label";

/** Technical metadata in the mono face: durations, timestamps, tempo, sizes, IDs. */
export function Meta({ as: Tag = "span", className, ...rest }: TextProps) {
  return <Tag className={cx("meta", className)} {...rest} />;
}

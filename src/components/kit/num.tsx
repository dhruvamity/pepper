import { cx } from "./cx";
import type { TextProps } from "./label";

/** Display numeral with tabular figures. */
export function Num({ as: Tag = "span", className, ...rest }: TextProps) {
  return <Tag className={cx("num", className)} {...rest} />;
}

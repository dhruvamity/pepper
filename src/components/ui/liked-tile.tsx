import { PepperGlyph } from "../icons";
import { cx } from "../kit/cx";

/** Liked Songs' tile: the Pepper glyph on the accent. */
export function LikedTile({ className, glyph = "h-1/2 w-1/2" }: { className?: string; glyph?: string }) {
  return (
    <span className={cx("grid shrink-0 place-items-center bg-accent text-on-accent", className)} style={{ backgroundImage: "linear-gradient(150deg, rgb(255 255 255 / 0.22), transparent 55%, rgb(0 0 0 / 0.18))" }}>
      <PepperGlyph className={glyph} />
    </span>
  );
}

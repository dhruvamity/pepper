import { cx } from "./cx";
import { mix } from "./color";

/** A person's picture, or their initials on a light shade of the hue. */
export function PersonAvatar({ name, src, size = 40, hue = "var(--color-accent)", className }: { name: string; src?: string; size?: number; hue?: string; className?: string }) {
  const initials = name.trim().split(/\s+/).map((word) => word[0] ?? "").join("").slice(0, size < 36 ? 1 : 2).toUpperCase() || "?";
  return (
    <span
      aria-hidden
      // The initials are drawn by CSS: decoration, never part of a control's visible text.
      data-initials={src ? undefined : initials}
      className={cx("grid shrink-0 place-items-center overflow-hidden rounded-full font-bold after:content-[attr(data-initials)]", className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38), color: mix(hue, 22, "black"), backgroundColor: mix(hue, 82, "white") }}
    >
      {src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" referrerPolicy="no-referrer" width={size} height={size} className="h-full w-full object-cover" />
      )}
    </span>
  );
}

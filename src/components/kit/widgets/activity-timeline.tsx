"use client";

import { useState, type ReactNode } from "react";
import { PulseIcon } from "../../icons";
import { mix } from "../color";
import { cx } from "../cx";
import { Plate } from "../plate";
import { Segmented } from "../segmented";

/** From the Components kit's Activity Timeline, fed by the caller. */
export const meta = {
  id: "social-activity-timeline",
  name: "Activity Timeline",
  description: "A feed on a ruled rail with optional filters, a live mark for things happening now and a trailing slot.",
  notes: [
    "Likes, unread marks and the sample arrivals are left out: Pepper has no data for them.",
    "Items arrive newest first; pass a new array when the feed changes.",
  ],
} as const;

export interface ActivityItem {
  id: string;
  /** Who did it, or what it was. */
  who: ReactNode;
  /** What happened, in one string or element. */
  text?: ReactNode;
  /** Relative time, or a <time> element. */
  when: ReactNode;
  /** Replaces the rail's icon circle, for a person's picture. */
  avatar?: ReactNode;
  icon?: ReactNode;
  /** Matched against the filters. */
  kind?: string;
  trailing?: ReactNode;
  /** Happening now. */
  live?: boolean;
}

export function ActivityTimeline({
  title,
  items,
  filters,
  max,
  empty = "Nothing here yet.",
  framed = true,
  className,
}: {
  title?: string;
  items: ActivityItem[];
  /** Filter chips; “All” is added in front. */
  filters?: readonly { value: string; label: string }[];
  max?: number;
  empty?: string;
  /** Without a frame it sits inside another surface. */
  framed?: boolean;
  className?: string;
}) {
  const [filter, setFilter] = useState("all");
  const shown = items.filter((item) => filter === "all" || item.kind === filter).slice(0, max ?? items.length);
  const live = items.filter((item) => item.live).length;
  const body = (
    <>
      {title && (
        <div className="flex min-h-7 flex-wrap items-center gap-2">
          <PulseIcon size={20} className="text-accent" />
          <h2 className="text-[15px] font-semibold">{title}</h2>
          {live > 0 && (
            <span className="ml-auto inline-flex h-[26px] items-center gap-2 rounded-full bg-accent/15 px-2.5 text-xs font-semibold text-accent">
              <span aria-hidden className="relative h-[7px] w-[7px]">
                <span className="absolute inset-0 animate-ping rounded-full bg-accent motion-reduce:animate-none" />
                <span className="absolute inset-0 rounded-full bg-accent" />
              </span>
              {live} live
            </span>
          )}
        </div>
      )}
      {filters && <Segmented size="sm" label={`Filter ${title?.toLowerCase() ?? "feed"}`} options={[{ value: "all", label: "All" }, ...filters]} value={filter} onChange={setFilter} className="mt-3" />}
      {shown.length === 0 ? (
        <p className="py-6 text-[13px] text-subdued">{empty}</p>
      ) : (
        <div className={cx("relative", (title || filters) && "mt-3")}>
          <span aria-hidden className="absolute bottom-4 left-[17px] top-4 w-0.5" style={{ backgroundImage: "repeating-linear-gradient(180deg, var(--color-tick) 0 2px, transparent 2px 6px)" }} />
          <ul className="space-y-1">
            {shown.map((item) => (
              <li key={item.id} className="relative flex items-center gap-3 py-1.5">
                <span
                  className={cx("relative z-[1] grid h-9 w-9 shrink-0 place-items-center rounded-full ring-4 ring-surface", !item.avatar && "text-accent")}
                  style={item.avatar ? undefined : { backgroundColor: mix("var(--color-accent)", 16, "var(--color-card)") }}
                >
                  {item.avatar ?? item.icon ?? <PulseIcon size={16} />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="line-clamp-2 break-words text-[13.5px]">
                    <span className="font-semibold">{item.who}</span>
                    {item.text && <> <span className="text-subdued">{item.text}</span></>}
                  </div>
                  <div className={cx("meta text-[11.5px]", item.live ? "text-accent" : "text-subdued")}>{item.when}</div>
                </div>
                {item.trailing && <div className="shrink-0">{item.trailing}</div>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
  return framed ? (
    <Plate as="section" className={cx("p-5", className)}>
      {body}
    </Plate>
  ) : (
    <div className={className}>{body}</div>
  );
}

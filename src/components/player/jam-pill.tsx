"use client";

import { jamButtonLabel, setJamOpen, useJam } from "@/lib/client/jam";
import { UsersIcon } from "../icons";
import { cx } from "../kit/cx";

/** Phone-only pill above the mini player while a Jam room is active (Jam has no tab of its own). */
export function JamPill() {
  const room = useJam((s) => s.room);
  const connection = useJam((s) => s.connection);
  const label = useJam(jamButtonLabel);
  if (!room) return null;
  const live = connection === "live";
  return (
    <div className="flex justify-end px-3 pb-1.5 md:hidden">
      <button type="button" data-ow-hover="off" aria-label="Open Jam" onClick={() => setJamOpen(true)} className="ow-press pointer-events-auto flex items-center gap-2 rounded-full bg-accent px-3.5 py-2 text-xs font-semibold text-on-accent shadow-float">
        <span aria-hidden className={cx("h-2 w-2 rounded-full bg-on-accent", !live && "animate-pulse opacity-60")} />
        <UsersIcon size={14} filled />
        {live ? `Jam · ${room.members.length} listening` : label}
      </button>
    </div>
  );
}

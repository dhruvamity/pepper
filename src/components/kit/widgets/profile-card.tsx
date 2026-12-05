"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { CheckIcon, CopyIcon } from "../../icons";
import { PersonAvatar } from "../avatar";
import { mix } from "../color";
import { cx } from "../cx";
import { Plate } from "../plate";

/** From the Components kit's Profile Card, reduced to what Pepper knows about a person. */
export const meta = {
  id: "social-profile-card",
  name: "Profile Card",
  description: "A person at a glance: cover band, avatar, name, copyable Pepper ID and their actions.",
  notes: ["Follow, presence editing and follower counts are left out: Pepper has no data for them.", "Long IDs truncate; Copy takes the whole value."],
} as const;

/** A Pepper ID that copies itself. */
function IdChip({ id, onCopy, className }: { id: string; onCopy?: (ok: boolean) => void; className?: string }) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(id);
      setCopied(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(false), 1400);
      onCopy?.(true);
    } catch {
      onCopy?.(false);
    }
  };
  return (
    <button type="button" onClick={() => void copy()} aria-label={`Copy Pepper ID ${id}`} className={cx("ow-tap flex h-7 min-w-0 items-center gap-2 rounded-full bg-well px-3 text-xs", className)}>
      <span className="meta truncate">{id}</span>
      {copied ? <CheckIcon size={13} className="shrink-0 text-success" /> : <CopyIcon size={13} className="shrink-0 text-subdued" />}
    </button>
  );
}

/** The same person as one row in a list: avatar, name, Pepper ID and actions. */
export function ProfileRow({ name, href, avatar, detail, id, onCopy, actions }: { name: string; /** Their profile page. */ href?: string; avatar?: string; detail?: ReactNode; id: string; onCopy?: (ok: boolean) => void; actions?: ReactNode }) {
  return (
    <Plate as="li" className="flex flex-wrap items-center gap-3 p-3">
      <PersonAvatar name={name} src={avatar} size={44} />
      <div className="min-w-0 flex-1 basis-36">
        <div className="truncate text-sm font-semibold">{href ? <Link href={href} className="hover:underline">{name}</Link> : name}</div>
        {detail && <div className="truncate text-xs text-subdued">{detail}</div>}
        <IdChip id={id} onCopy={onCopy} className="mt-1.5 max-w-full" />
      </div>
      {actions && <div className="ml-auto flex items-center gap-2">{actions}</div>}
    </Plate>
  );
}

export function ProfileCard({
  name,
  avatar,
  detail,
  badge,
  id,
  onCopy,
  actions,
  children,
  className,
}: {
  name: string;
  avatar?: string;
  /** One short line under the name. */
  detail?: ReactNode;
  badge?: ReactNode;
  /** Pepper ID, shown with a copy button. */
  id?: string;
  /** Called after the ID is copied (or copying fails). */
  onCopy?: (ok: boolean) => void;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <Plate hue="var(--color-accent)" glow={0.14} grain className={cx("p-3", className)}>
      <div
        aria-hidden
        className="h-20 rounded-[14px]"
        style={{
          backgroundColor: mix("var(--color-accent)", 22, "var(--color-surface)"),
          backgroundImage: `radial-gradient(rgb(255 255 255 / 0.16) 1px, transparent 1.4px), radial-gradient(90% 130% at 12% 0%, ${mix("var(--color-accent)", 85)}, transparent 62%)`,
          backgroundSize: "12px 12px, 100% 100%",
        }}
      />
      <div className="-mt-9 flex items-end justify-between gap-3 pl-3">
        <PersonAvatar name={name} src={avatar} size={72} className="ring-4 ring-elevated" />
        {badge}
      </div>
      <div className="mt-3 px-2">
        <div className="truncate font-display text-xl font-semibold tracking-tight">{name}</div>
        {detail && <div className="truncate text-[13px] text-subdued">{detail}</div>}
        {id && (
          <div className="mt-2 flex items-center gap-2">
            <span className="eyebrow shrink-0">Pepper ID</span>
            <IdChip id={id} onCopy={onCopy} />
          </div>
        )}
        {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
      </div>
      {children}
    </Plate>
  );
}

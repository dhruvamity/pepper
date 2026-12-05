"use client";

import { useState, type ReactNode } from "react";
import { BellIcon, ChevronDownIcon, DismissIcon } from "../../icons";
import { mix } from "../color";
import { cx } from "../cx";
import { Plate } from "../plate";

/** From the Components kit's Notification Stack, with actions on each item. */
export const meta = {
  id: "notifications-notification-stack",
  name: "Notification Stack",
  description: "Waiting notifications that rest as a stack and fan out into a list, each with its own actions.",
  notes: ["Dismissing only hides a notification here; Accept and Decline act on the server.", "No sample data and no restore button."],
} as const;

export interface StackItem {
  id: string;
  title: string;
  body: string;
  icon: ReactNode;
  /** Short note on the right, e.g. the time left. */
  time?: string;
  actions?: ReactNode;
}

export function NotificationStack({ items, onDismiss, title = "Notifications", className }: { items: StackItem[]; onDismiss: (id: string) => void; title?: string; className?: string }) {
  const [open, setOpen] = useState(false);
  const shown = open ? items : items.slice(0, 1);
  const behind = open ? 0 : Math.min(items.length - 1, 2);
  return (
    <Plate as="aside" float hue="var(--color-accent)" glow={0.2} aria-label={title} className={cx("p-3", className)}>
      <div className="flex min-h-7 items-center gap-2 px-1">
        <BellIcon size={18} className="text-accent" />
        <span className="text-sm font-semibold">{title}</span>
        <span className="num text-sm text-subdued">{items.length}</span>
        {items.length > 1 && (
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="ml-auto flex h-7 items-center gap-1.5 rounded-full bg-well px-3 text-xs font-semibold shadow-[inset_0_0_0_1px_var(--color-hair)]">
            {open ? "Stack" : "Show all"}
            <ChevronDownIcon size={10} className={open ? "rotate-180" : ""} />
          </button>
        )}
      </div>
      <ul aria-live="polite" className="mt-2 flex max-h-[50dvh] flex-col gap-2 overflow-y-auto no-scrollbar">
        {shown.map((item) => (
          <li key={item.id} className="animate-pop-in rounded-2xl bg-elevated-hover p-2.5 shadow-[inset_0_0_0_1px_var(--color-hair)]">
            <div className="flex items-start gap-2.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-accent" style={{ backgroundColor: mix("var(--color-accent)", 16) }}>
                {item.icon}
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-semibold">{item.title}</div>
                <div className="text-[13px] text-subdued">
                  {item.body}
                  {item.time && <span className="meta"> · {item.time}</span>}
                </div>
              </div>
              <button type="button" aria-label={`Dismiss ${item.title}`} onClick={() => onDismiss(item.id)} className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-subdued">
                <DismissIcon size={11} />
              </button>
            </div>
            {item.actions && <div className="mt-2 flex gap-2 pl-[46px]">{item.actions}</div>}
          </li>
        ))}
      </ul>
      {Array.from({ length: behind }, (_, i) => (
        <div key={i} aria-hidden className="mx-auto h-1.5 rounded-b-xl bg-elevated-hover" style={{ width: `${92 - i * 10}%`, opacity: 0.7 - i * 0.3 }} />
      ))}
    </Plate>
  );
}

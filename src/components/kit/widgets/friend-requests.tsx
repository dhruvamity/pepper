"use client";

import { useState, type ReactNode } from "react";
import { CheckIcon, CloseIcon, UserPlusIcon } from "../../icons";
import { PersonAvatar } from "../avatar";
import { Button } from "../button";
import { cx } from "../cx";
import { Plate } from "../plate";
import { Segmented } from "../segmented";

/** From the Components kit's Friend Requests, for Pepper's contact and Jam requests. */
export const meta = {
  id: "social-friend-requests",
  name: "Friend Requests",
  description: "Incoming requests to accept or decline and the ones you have sent, in two tabs with a live pending count.",
  notes: [
    "“Suggested” becomes “Sent”: Pepper has no people suggestions, and answers cannot be undone.",
    "Rows come straight from the server; buttons wait while an answer is being saved.",
  ],
} as const;

export interface RequestRow {
  id: string;
  name: string;
  avatar?: string;
  /** One line: what is being asked. */
  detail: ReactNode;
  accept?: { label: string; ariaLabel?: string; run: () => Promise<unknown>; disabled?: boolean };
  decline?: { ariaLabel: string; run: () => Promise<unknown>; disabled?: boolean };
}

export function FriendRequests({ title, incoming, sent, loading, className }: { title: string; incoming: RequestRow[]; sent: RequestRow[]; loading?: boolean; className?: string }) {
  const [tab, setTab] = useState<"incoming" | "sent">("incoming");
  const [busy, setBusy] = useState<string[]>([]);
  const act = async (id: string, run: () => Promise<unknown>) => {
    setBusy((ids) => [...ids, id]);
    try {
      await run();
    } finally {
      setBusy((ids) => ids.filter((x) => x !== id));
    }
  };
  const pending = incoming.length;
  const rows = tab === "incoming" ? incoming : sent;
  return (
    <Plate as="section" hue="var(--color-accent)" glow={pending ? 0.24 : 0.08} className={cx("p-5", className)}>
      <div className="flex items-center gap-2">
        <UserPlusIcon size={20} className="text-accent" />
        <h2 className="text-[15px] font-semibold">{title}</h2>
      </div>
      <div className="mt-4 flex items-baseline gap-2.5">
        <span className={cx("num text-[52px]", pending ? "text-essential" : "text-muted")}>{pending}</span>
        <span className="text-sm text-subdued">{loading ? "checking…" : pending === 1 ? "request waiting" : pending ? "requests waiting" : "all caught up"}</span>
      </div>
      <Segmented
        fill
        size="sm"
        label={`${title} to show`}
        options={[
          { value: "incoming", label: pending ? `Incoming · ${pending}` : "Incoming" },
          { value: "sent", label: sent.length ? `Sent · ${sent.length}` : "Sent" },
        ]}
        value={tab}
        onChange={setTab}
        className="mt-4"
      />
      {rows.length === 0 ? (
        <p className="pb-1 pt-6 text-center text-[13px] text-subdued">{tab === "incoming" ? "New requests show up here." : "Nothing waiting for an answer."}</p>
      ) : (
        <ul className="mt-2 divide-y divide-hair">
          {rows.map((row) => {
            const waiting = busy.includes(row.id);
            return (
              <li key={row.id} className="flex flex-wrap items-center gap-3 py-3">
                <PersonAvatar name={row.name} src={row.avatar} />
                <div className="min-w-0 flex-1 basis-40">
                  <p className="truncate text-sm font-semibold">{row.name}</p>
                  <p className="text-xs text-subdued">{row.detail}</p>
                </div>
                <div className="ml-auto flex gap-1.5">
                  {row.decline && (
                    <Button size="sm" aria-label={row.decline.ariaLabel} disabled={waiting || row.decline.disabled} onClick={() => void act(row.id, row.decline!.run)} className="w-8 px-0! text-subdued">
                      <CloseIcon size={14} />
                    </Button>
                  )}
                  {row.accept && (
                    <Button size="sm" variant="primary" aria-label={row.accept.ariaLabel} disabled={waiting || row.accept.disabled} onClick={() => void act(row.id, row.accept!.run)} icon={<CheckIcon size={13} />}>
                      {row.accept.label}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Plate>
  );
}

"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { api, fetcher } from "@/lib/client/api";
import { respondToJamRequest, useJam } from "@/lib/client/jam";
import { useMe } from "@/lib/client/me";
import { toast } from "@/lib/client/toast";
import type { JamRequest, UserProfile } from "@/lib/types";
import { UserPlusIcon, UsersIcon } from "../icons";
import { Button } from "../kit/button";
import { NotificationStack, type StackItem } from "../kit/widgets/notification-stack";

interface Social {
  connections: { id: string; status: string; requestedBy: string; user: Pick<UserProfile, "uid" | "name"> }[];
  jamRequests: JamRequest[];
}

const HIDDEN_KEY = "pepper.hiddenNotifications";

function readHidden(): string[] {
  try {
    return JSON.parse(sessionStorage.getItem(HIDDEN_KEY) ?? "[]") as string[];
  } catch {
    return [];
  }
}

const timeLeft = (ms: number) => (ms < 60_000 ? "under 1 min left" : `${Math.ceil(ms / 60_000)} min left`);

/** Jam invites expire after 30 minutes, so they follow the listener to whatever screen they're on. */
export function Notifications() {
  const path = usePathname();
  // These pages already show the same requests.
  const elsewhere = path === "/friends" || path.startsWith("/jam/");
  const { data: me } = useMe();
  const { data: social, mutate: refresh } = useSWR<Social>("/api/connections", fetcher, { refreshInterval: 20_000 });
  const { mutate } = useSWRConfig();
  const inRoom = useJam((s) => Boolean(s.room));
  const [hidden, setHidden] = useState<string[]>(readHidden);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(timer);
  }, []);

  if (elsewhere || !me || !social) return null;
  const uid = me.user.uid;

  const act = async (work: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await work();
    } catch (error) {
      toast((error as Error).message, "error");
    } finally {
      await refresh();
      setBusy(false);
    }
  };
  const actions = (name: string, what: string, accept: () => Promise<unknown>, decline: () => Promise<unknown>, blocked = false) => (
    <>
      <Button variant="primary" size="sm" aria-label={`Accept ${what} from ${name}`} disabled={busy || blocked} onClick={() => void act(accept)}>
        Accept
      </Button>
      <Button size="sm" aria-label={`Decline ${what} from ${name}`} disabled={busy} onClick={() => void act(decline)}>
        Decline
      </Button>
    </>
  );
  const connection = (userId: string, action: "accept" | "decline") => async () => {
    await api("/api/connections", { method: "PATCH", body: { userId, action } });
    await mutate("/api/me");
  };

  const items: StackItem[] = [
    ...social.jamRequests
      .filter((r) => r.toUid === uid && r.status === "pending" && r.expiresAt > now)
      .map((r) => ({
        id: `jam:${r.id}`,
        title: `${r.fromName} invited you to Jam`,
        body: inRoom ? "Leave your Jam to accept" : "Jam invite",
        time: timeLeft(r.expiresAt - now),
        icon: <UsersIcon size={18} />,
        actions: actions(r.fromName, "Jam invite", () => respondToJamRequest(r.id, "accept"), () => respondToJamRequest(r.id, "decline"), inRoom),
      })),
    ...social.connections
      .filter((c) => c.status === "pending" && c.requestedBy !== uid)
      .map((c) => ({
        id: `contact:${c.id}`,
        title: c.user.name,
        body: "Wants to connect",
        icon: <UserPlusIcon size={18} />,
        actions: actions(c.user.name, "contact request", connection(c.user.uid, "accept"), connection(c.user.uid, "decline")),
      })),
  ].filter((item) => !hidden.includes(item.id));

  if (!items.length) return null;
  return (
    <NotificationStack
      items={items}
      onDismiss={(id) => {
        const next = [...hidden, id].slice(-50);
        setHidden(next);
        try {
          sessionStorage.setItem(HIDDEN_KEY, JSON.stringify(next));
        } catch {
          // storage disabled
        }
      }}
      className="fixed inset-x-3 bottom-[calc(var(--bottom-nav-h)+var(--mini-player-h)+env(safe-area-inset-bottom)+8px)] z-50 md:bottom-[calc(var(--player-bar-h)+12px)] md:left-auto md:right-5 md:w-[360px]"
    />
  );
}

"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { CheckIcon, LinkIcon, UserPlusIcon } from "@/components/icons";
import { PersonAvatar } from "@/components/kit/avatar";
import { Button, buttonClass } from "@/components/kit/button";
import { Plate } from "@/components/kit/plate";
import { TopBar } from "@/components/nav/top-bar";
import { api, fetcher } from "@/lib/client/api";
import { toast } from "@/lib/client/toast";

interface Invite {
  user: { uid: string; name: string; photoURL?: string };
  self: boolean;
  status: "pending" | "accepted" | "declined" | null;
  requestedBy: string | null;
}

/** Landing page for an invite link or QR code: one tap to send (or accept) a contact request. */
export default function AddContactPage() {
  const { code } = useParams<{ code: string }>();
  const router = useRouter();
  const { mutate } = useSWRConfig();
  const { data, error, isLoading, mutate: refresh } = useSWR<Invite>(`/api/invites/${encodeURIComponent(code)}`, fetcher, { shouldRetryOnError: false });
  const [busy, setBusy] = useState(false);
  const connect = async () => {
    setBusy(true);
    try {
      const { connection } = await api<{ connection: { status: string } }>("/api/connections", { body: { inviteCode: code } });
      await Promise.all([refresh(), mutate("/api/connections")]);
      toast(connection.status === "accepted" ? `You’re connected with ${data?.user.name}` : `Contact request sent to ${data?.user.name}`);
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };
  const sent = data?.status === "pending" && data.requestedBy !== data.user.uid;
  const canConnect = data && !data.self && data.status !== "accepted" && !sent;
  return (
    <>
      <TopBar />
      <div className="mx-auto max-w-md px-3 py-6">
        <Plate hue="var(--color-accent)" glow={0.4} grain className="flex flex-col items-center gap-4 rounded-sheet px-6 py-8 text-center">
          {isLoading && <p className="text-sm text-subdued">Loading invite…</p>}
          {error && (
            <>
              <span className="grid h-[76px] w-[76px] place-items-center rounded-full bg-danger/15 text-danger">
                <LinkIcon size={34} />
              </span>
              <h1 className="text-balance text-2xl font-semibold tracking-tight">This invite link doesn’t work</h1>
              <p role="alert" className="text-sm text-subdued">{(error as Error).message}</p>
              <Link href="/friends" className={buttonClass({ variant: "primary", size: "lg", block: true })}>
                Go to Friends
              </Link>
            </>
          )}
          {data && (
            <>
              <PersonAvatar name={data.user.name} src={data.user.photoURL} size={84} className="ring-4 ring-sel" />
              <h1 className="text-balance text-3xl font-semibold tracking-tight">{data.self ? "This is your invite link" : data.user.name}</h1>
              {data.self ? (
                <p className="text-sm text-subdued">Share it with friends so they can connect with you on Pepper.</p>
              ) : data.status === "accepted" ? (
                <p className="flex items-center justify-center gap-2 text-sm font-semibold">
                  <CheckIcon size={16} className="text-success" /> You’re already connected
                </p>
              ) : sent ? (
                <p className="text-sm text-subdued">Contact request sent. {data.user.name} can accept it from their Friends page.</p>
              ) : (
                <p className="text-sm text-subdued">{data.status === "pending" ? `${data.user.name} already sent you a request. Connecting accepts it.` : "Connect to Jam together, share listening activity and edit playlists as a team."}</p>
              )}
              <div className="w-full space-y-2">
                {canConnect && (
                  <Button variant="primary" size="lg" block disabled={busy} onClick={() => void connect()} icon={<UserPlusIcon size={18} />}>
                    {data.status === "pending" ? "Accept and connect" : `Connect with ${data.user.name}`}
                  </Button>
                )}
                <Button variant="ghost" size="lg" block onClick={() => router.push("/friends")}>
                  Open Friends &amp; Jams
                </Button>
              </div>
            </>
          )}
        </Plate>
      </div>
    </>
  );
}

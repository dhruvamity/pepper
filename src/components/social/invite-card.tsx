"use client";

import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import useSWR from "swr";
import { api, fetcher } from "@/lib/client/api";
import { toast } from "@/lib/client/toast";
import { parseInviteInput } from "@/lib/invite";
import { CopyIcon, QrCodeIcon, RetryIcon, ShareIcon, UserPlusIcon } from "../icons";
import { Button } from "../kit/button";
import { ProfileCard } from "../kit/widgets/profile-card";

/** Your Profile Card for inviting friends: the invite link as share, copy and QR, and a box to paste a friend's. */
export function InviteCard({ name, avatar, uid, onConnected }: { name?: string; avatar?: string; uid?: string; onConnected: () => Promise<unknown> }) {
  const router = useRouter();
  const { data: invite, mutate } = useSWR<{ code: string; path: string }>(uid ? "/api/me/invite" : null, fetcher, { revalidateOnFocus: false });
  const [qr, setQr] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const url = invite && typeof window !== "undefined" ? new URL(invite.path, window.location.origin).href : "";

  const share = async () => {
    if (!url) return;
    try {
      if (navigator.share) await navigator.share({ title: "Connect with me on Pepper", url });
      else {
        await navigator.clipboard.writeText(url);
        toast("Invite link copied");
      }
    } catch (error) {
      if ((error as DOMException).name !== "AbortError") setQr(true);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      toast("Invite link copied");
    } catch {
      setQr(true);
    }
  };
  const rotate = async () => {
    if (!confirm("Replace your invite link? Links you already shared will stop working.")) return;
    try {
      await mutate(api("/api/me/invite", { body: { rotate: true } }), { revalidate: false });
      toast("New invite link ready");
    } catch (error) {
      toast((error as Error).message, "error");
    }
  };
  const connect = async (event: React.FormEvent) => {
    event.preventDefault();
    const parsed = parseInviteInput(input);
    if (!parsed) return toast("Paste a Pepper invite link or Pepper ID", "error");
    if ("inviteCode" in parsed) {
      setInput("");
      router.push(`/add/${parsed.inviteCode}`);
      return;
    }
    setBusy(true);
    try {
      const { connection } = await api<{ connection: { status: string } }>("/api/connections", { body: parsed });
      setInput("");
      await onConnected();
      toast(connection.status === "accepted" ? "You’re connected" : "Contact request sent");
    } catch (error) {
      toast((error as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <ProfileCard
      name={name ?? "You"}
      avatar={avatar}
      detail="Send your link or let a friend scan the code. Opening it connects you."
      id={uid}
      onCopy={(ok) => (ok ? toast("Pepper ID copied") : toast("Could not copy Pepper ID", "error"))}
      actions={
        <>
          <Button size="sm" variant="primary" disabled={!url} onClick={() => void share()} icon={<ShareIcon size={15} />}>
            Share link
          </Button>
          <Button size="sm" disabled={!url} onClick={() => void copy()} icon={<CopyIcon size={15} />}>
            Copy link
          </Button>
          <Button size="sm" disabled={!url} aria-expanded={qr} onClick={() => setQr((open) => !open)} icon={<QrCodeIcon size={15} />}>
            {qr ? "Hide QR code" : "Show QR code"}
          </Button>
        </>
      }
    >
      <div className="px-2 pb-2">
        {qr && url && (
          <div className="mt-3 flex flex-col items-center gap-3 rounded-card bg-well p-4">
            <QRCodeSVG value={url} size={176} marginSize={3} title="Scan to connect on Pepper" className="rounded-control" />
            <input aria-label="Your invite link" value={url} readOnly onFocus={(event) => event.target.select()} className="field meta h-9 px-3 text-center text-xs" />
            <Button size="sm" variant="ghost" onClick={() => void rotate()} icon={<RetryIcon size={13} />}>
              Replace link
            </Button>
          </div>
        )}
        <form className="mt-4 flex flex-wrap gap-2 border-t border-hair pt-4" onSubmit={(event) => void connect(event)}>
          <input value={input} onChange={(event) => setInput(event.target.value)} aria-label="Friend’s invite link or Pepper ID" placeholder="Paste a friend’s invite link" className="field h-10 min-w-0 flex-1 basis-48 px-3 text-sm" />
          <Button type="submit" disabled={busy || !input.trim()} icon={<UserPlusIcon size={16} />}>
            Connect
          </Button>
        </form>
      </div>
    </ProfileCard>
  );
}

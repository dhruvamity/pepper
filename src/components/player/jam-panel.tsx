"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import { useAuth } from "@/lib/client/auth";
import { useCatalog } from "@/lib/client/catalog";
import { connectSavedJam, enableJamAudio, jamPlaybackPosition, respondToJamRequest, sendJamAction, setJamMode, setJamOpen, startListeningJam, useJam } from "@/lib/client/jam";
import { fetcher } from "@/lib/client/api";
import type { Jam } from "@/lib/jam";
import type { JamRequest } from "@/lib/types";
import { usePlayer } from "@/lib/client/player/store";
import { toast } from "@/lib/client/toast";
import { PersonAvatar } from "../kit/avatar";
import { Button, buttonClass } from "../kit/button";
import { cx } from "../kit/cx";
import { Cover } from "../ui/cover";
import { Sheet } from "../ui/sheet";
import { resumeJamAudio } from "./engine";
import { LinkIcon, PlusIcon, QrCodeIcon, UsersIcon } from "@/components/icons";

const button = buttonClass({ variant: "primary" });
const secondary = buttonClass({ size: "sm" });

/** Where this device stands in the Jam, in status colours. */
function StatusChip() {
  const room = useJam((s) => s.room);
  const uid = useJam((s) => s.uid);
  const connection = useJam((s) => s.connection);
  if (!room && connection === "idle") return null;
  const [text, tone] =
    connection !== "live" ? [connection === "connecting" ? "Connecting…" : "Reconnecting…", "bg-warning/15 text-warning"] : room?.hostUid === uid ? ["Hosting", "bg-success/15 text-success"] : ["Joined", "bg-accent/15 text-accent"];
  return (
    <span role="status" className={cx("rounded-full px-2.5 py-1 text-xs font-semibold", tone)}>
      {text}
    </span>
  );
}

/** Jam invites waiting for this listener, answerable without leaving the panel. */
function IncomingInvites() {
  const uid = useJam((s) => s.uid);
  const inRoom = useJam((s) => Boolean(s.room));
  const { data, mutate } = useSWR<{ jamRequests: JamRequest[] }>("/api/connections", fetcher);
  const [busy, setBusy] = useState(false);
  const [openedAt] = useState(() => Date.now());
  const invites = data?.jamRequests.filter((r) => r.toUid === uid && r.status === "pending" && r.expiresAt > openedAt) ?? [];
  if (!invites.length) return null;
  return (
    <div className="space-y-2">
      <h3 className="eyebrow">Invites</h3>
      <ul className="space-y-2">
        {invites.map((invite) => (
          <li key={invite.id} className="flex items-center gap-3 rounded-control bg-well p-3">
            <PersonAvatar name={invite.fromName} size={36} />
            <p className="min-w-0 flex-1 text-sm">
              <span className="block truncate font-semibold">{invite.fromName}</span>
              <span className="block text-xs text-subdued">{inRoom ? "Leave this Jam to accept" : "Invited you to Jam"}</span>
            </p>
            <Button
              size="sm"
              variant="primary"
              disabled={busy || inRoom}
              aria-label={`Accept Jam invite from ${invite.fromName}`}
              onClick={async () => {
                setBusy(true);
                try {
                  await respondToJamRequest(invite.id, "accept");
                } catch (error) {
                  toast((error as Error).message, "error");
                } finally {
                  await mutate();
                  setBusy(false);
                }
              }}
            >
              Accept
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function JamPanel() {
  const { user } = useAuth();
  const uid = user?.uid;
  const open = useJam((s) => s.open);
  const room = useJam((s) => s.room);
  const syncProgress = useJam((s) => Boolean(s.room?.playback.playing && (s.mode === "in-person" || s.blocked)));
  useEffect(() => uid ? connectSavedJam(uid) : undefined, [uid]);
  useEffect(() => {
    if (!syncProgress) return;
    const timer = setInterval(() => {
      const time = jamPlaybackPosition();
      if (time !== null) usePlayer.getState().setProgress(time);
    }, 500);
    return () => clearInterval(timer);
  }, [syncProgress]);
  return (
    <Sheet open={open} onClose={() => setJamOpen(false)} label="Jam">
      {open ? (
        <div className="space-y-5 p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-2xl font-semibold">
              <UsersIcon size={24} filled className="text-accent" /> {room ? "Your Jam" : "Jam"}
            </h2>
            <StatusChip />
          </div>
          <IncomingInvites />
          {room ? <ActiveJam room={room} /> : <StartJam />}
        </div>
      ) : null}
    </Sheet>
  );
}

function StartJam() {
  const [invite, setInvite] = useState("");
  const [busy, setBusy] = useState(false);
  const connection = useJam((s) => s.connection);
  const router = useRouter();
  return (
    <>
      {connection === "idle" ? <p className="text-sm text-subdued">You’re listening on your own.</p> : (
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-sm text-subdued" role="status">Restoring your Jam…</p>
          <button type="button" className={secondary} onClick={() => void sendJamAction({ type: "leave" })}>Cancel reconnect</button>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} onClick={() => { setJamOpen(false); router.push("/friends"); }}>Jam with friends</button>
        <button type="button" className={secondary} disabled={busy} onClick={async () => {
          setBusy(true);
          try {
            await startListeningJam();
          } catch (error) {
            toast((error as Error).message, "error");
          } finally {
            setBusy(false);
          }
        }}>Start a Jam</button>
      </div>
      <form className="space-y-2 border-t border-line pt-4" onSubmit={(event) => {
        event.preventDefault();
        const code = invite.trim().match(/^(?:https?:\/\/[^/]+\/jam\/)?([a-f0-9]{24})(?:[/?#].*)?$/i)?.[1];
        if (!code) return toast("Enter a Pepper Jam invite link or code", "error");
        setJamOpen(false);
        router.push(`/jam/${code.toLowerCase()}`);
      }}>
        <label htmlFor="jam-invite" className="eyebrow block">Have an invite?</label>
        <div className="flex gap-2">
          <input id="jam-invite" autoComplete="off" value={invite} onChange={(event) => setInvite(event.target.value)} placeholder="Invite link or code" className="field min-w-0 flex-1 px-3 py-2 text-base" />
          <button type="submit" className={buttonClass()}>Open</button>
        </div>
      </form>
    </>
  );
}

function ActiveJam({ room }: { room: Jam }) {
  const uid = useJam((s) => s.uid);
  const blocked = useJam((s) => s.blocked);
  const mode = useJam((s) => s.mode);
  const { catalog } = useCatalog();
  const [qr, setQR] = useState(false);
  const [suggest, setSuggest] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const host = uid === room.hostUid;
  const invite = new URL(`/jam/${room.id}`, window.location.origin).href;
  const current = room.playback.track && catalog?.byId.get(room.playback.track.id);
  const { data, error, isLoading, mutate } = useSWR<{ tracks: { id: string; likedBy: number }[] }>(
    suggest ? `/api/jams/${room.id}/recommendations` : null,
    { revalidateOnFocus: false },
  );

  return (
    <>
      {current && (
        <div className="flex items-center gap-3 rounded-control bg-well p-3">
          <Cover image={current.cover} className="h-12 w-12 shrink-0" />
          <div className="min-w-0">
            <p className="truncate font-semibold">{current.title}</p>
            <p className="eyebrow">{room.playback.playing ? "Playing" : "Paused"}</p>
          </div>
        </div>
      )}
      {blocked && mode === "remote" && (
        <button type="button" className={button} onClick={() => {
          enableJamAudio();
          resumeJamAudio();
        }}>Enable audio on this device</button>
      )}
      {!host && (
        <label className="flex items-center justify-between gap-3 text-sm">
          Listen on
          <select value={mode} onChange={(event) => {
            setJamMode(event.target.value === "remote" ? "remote" : "in-person");
            resumeJamAudio();
          }} className="field w-auto px-3 py-2">
            <option value="remote">This device</option>
            <option value="in-person">Host’s speaker</option>
          </select>
        </label>
      )}
      <div className="flex flex-wrap gap-2">
        <Link href="/friends" className={secondary} onClick={() => setJamOpen(false)}><UsersIcon size={16} /> Invite a friend</Link>
        <button type="button" className={secondary} onClick={async () => {
          try {
            if (navigator.share) await navigator.share({ title: "Join my Pepper Jam", url: invite });
            else {
              await navigator.clipboard.writeText(invite);
              toast("Jam invite copied");
            }
          } catch (error) {
            if ((error as Error).name !== "AbortError") setQR(true);
          }
        }}><LinkIcon size={16} /> Share invite</button>
        <button type="button" className={secondary} aria-expanded={qr} onClick={() => setQR(!qr)}><QrCodeIcon size={16} /> QR code</button>
        <button type="button" className={secondary} onClick={() => {
          setJamOpen(false);
          usePlayer.getState().setView("queue");
        }}>Open shared queue</button>
      </div>
      {qr && (
        <div className="flex flex-col items-center gap-3">
          <QRCodeSVG value={invite} size={176} marginSize={3} title="Scan to join this Jam" className="rounded-control" />
          <input aria-label="Jam invite link" value={invite} readOnly onFocus={(event) => event.target.select()} className="field meta px-3 py-2 text-xs" />
        </div>
      )}
      <div className="space-y-2 border-t border-line pt-4">
        <h3 className="eyebrow">Participants ({room.members.length})</h3>
        <ul className="space-y-2">
          {room.members.map((member) => (
            <li key={member.uid} className="flex items-center gap-3 text-sm">
              <PersonAvatar name={member.name} size={32} hue={member.uid === room.hostUid ? "var(--color-accent)" : "var(--color-subdued)"} />
              <span className="min-w-0 flex-1 truncate">{member.name}{member.uid === uid && " (you)"}{member.uid === room.hostUid && " · Host"}</span>
              {host && member.uid !== uid && (
                <Button variant="ghost" size="sm" aria-label={`Remove ${member.name}`} onClick={() => void sendJamAction({ type: "remove", uid: member.uid })}>
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>
      {!host && !room.guestsControlPlayback && <p className="text-sm text-subdued">The host controls playback. You can still add songs.</p>}
      {host && (
        <div className="space-y-3 border-t border-line pt-4">
          <label className="flex items-center justify-between gap-3 text-sm">
            Let guests change playback
            <input type="checkbox" checked={room.guestsControlPlayback} className="switch" onChange={(event) => void sendJamAction({ type: "permissions", playback: event.target.checked })} />
          </label>
          <label className="flex items-center justify-between gap-3 text-sm">
            Let guests change speaker volume
            <input type="checkbox" checked={room.guestsControlVolume} className="switch" onChange={(event) => void sendJamAction({ type: "permissions", volume: event.target.checked })} />
          </label>
        </div>
      )}
      {(host || room.guestsControlVolume) && <SharedVolume volume={room.volume} />}
      <div className="space-y-3 border-t border-line pt-4">
        <button type="button" className={secondary} onClick={() => setSuggest(!suggest)} aria-expanded={suggest}>Group recommendations</button>
        {isLoading && <p className="text-sm text-subdued">Finding songs for the group…</p>}
        {suggest && error && <button type="button" className="block rounded-control text-sm text-subdued hover:text-essential" onClick={() => void mutate()}>Couldn’t load suggestions. Try again.</button>}
        {suggest && data && !data.tracks.length && <p className="text-sm text-subdued">No suggestions for this queue yet.</p>}
        {suggest && data?.tracks.map(({ id, likedBy }) => {
          const track = catalog?.byId.get(id);
          if (!track) return null;
          const queued = room.queue.some((song) => song.id === id);
          return (
            <div key={id} className="flex items-center gap-3">
              <Cover image={track.cover} className="h-9 w-9 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{track.title}</p>
                <p className="truncate text-xs text-subdued">{likedBy ? `Liked by ${likedBy} in this Jam` : track.artists.map((artist) => artist.name).join(", ")}</p>
              </div>
              <button type="button" disabled={queued} aria-label={`Add ${track.title} to the Jam queue`} className="ow-tap rounded-full p-2 text-subdued hover:text-essential disabled:opacity-40" onClick={() => void sendJamAction({ type: "add", ids: [id] })}><PlusIcon size={18} /></button>
            </div>
          );
        })}
      </div>
      <button type="button" disabled={leaving} className={buttonClass({ variant: "danger", block: true })} onClick={async () => {
        setLeaving(true);
        await sendJamAction({ type: "leave" });
        setLeaving(false);
      }}>{host ? "End Jam for everyone" : "Leave Jam"}</button>
    </>
  );
}

function SharedVolume({ volume }: { volume: number }) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (input.current) input.current.valueAsNumber = volume;
  }, [volume]);
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      Host speaker volume
      <input
        ref={input} type="range" min={0} max={1} step={0.01} defaultValue={volume}
        style={{ "--pct": `${volume * 100}%` } as React.CSSProperties}
        onInput={(event) => event.currentTarget.style.setProperty("--pct", `${event.currentTarget.valueAsNumber * 100}%`)}
        onPointerUp={(event) => void sendJamAction({ type: "volume", volume: event.currentTarget.valueAsNumber })}
        onKeyUp={(event) => {
          if (event.key.startsWith("Arrow") || event.key === "Home" || event.key === "End") void sendJamAction({ type: "volume", volume: event.currentTarget.valueAsNumber });
        }}
        className="range w-32"
      />
    </label>
  );
}

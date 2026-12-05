"use client";

import { useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { TopBar } from "@/components/nav/top-bar";
import { Cover } from "@/components/ui/cover";
import { activityPrivacy } from "@/lib/activity";
import { api, fetcher } from "@/lib/client/api";
import { joinListeningJam, respondToJamRequest, requestListeningJam, sendJamAction, setJamOpen, useJam } from "@/lib/client/jam";
import { useMe } from "@/lib/client/me";
import { toast } from "@/lib/client/toast";
import { useCatalog } from "@/lib/client/catalog";
import type { JamRequest, ListeningActivity, UserProfile } from "@/lib/types";
import { CheckIcon, CopyIcon, MusicNoteIcon, UserPlusIcon, UsersIcon, CloseIcon } from "@/components/icons";

interface Contact {
  id: string;
  status: "pending" | "accepted" | "declined";
  requestedBy: string;
  user: Pick<UserProfile, "uid" | "name" | "photoURL">;
  activity: ListeningActivity | null;
}
interface SocialResponse { connections: Contact[]; jamRequests: JamRequest[] }

export default function FriendsPage() {
  const { data: me, mutate: mutateMe } = useMe();
  const { data: social, mutate: refreshSocial } = useSWR<SocialResponse>("/api/connections", fetcher, { refreshInterval: 15_000 });
  const { catalog } = useCatalog();
  const { mutate } = useSWRConfig();
  const [pepperId, setPepperId] = useState("");
  const [busy, setBusy] = useState(false);
  const [savingPrivacy, setSavingPrivacy] = useState(false);
  const [sendingInvite, setSendingInvite] = useState(false);
  const room = useJam((s) => s.room);
  const connection = useJam((s) => s.connection);
  const { activitySharing: sharing, activityAudience: audience, activityVisibleTo: visibleTo } = activityPrivacy(me?.user);

  const accepted = (social?.connections ?? []).filter((contact) => contact.status === "accepted");
  const incoming = (social?.connections ?? []).filter((contact) => contact.status === "pending" && contact.requestedBy !== me?.user.uid);
  const outgoing = (social?.connections ?? []).filter((contact) => contact.status === "pending" && contact.requestedBy === me?.user.uid);
  const incomingJam = (social?.jamRequests ?? []).filter((request) => request.toUid === me?.user.uid && request.status === "pending");
  const outgoingJam = (social?.jamRequests ?? []).filter((request) => request.fromUid === me?.user.uid && request.status === "pending");
  const acceptedJam = (social?.jamRequests ?? []).filter((request) => request.status === "accepted" && request.jamId && room?.id !== request.jamId);

  async function changeConnection(userId: string, action: "accept" | "decline" | "remove") {
    try {
      if (action === "remove") await api("/api/connections", { method: "DELETE", body: { userId } });
      else await api("/api/connections", { method: "PATCH", body: { userId, action } });
      await Promise.all([refreshSocial(), mutate("/api/me")]);
    } catch (error) { toast((error as Error).message, "error"); }
  }

  async function savePrivacy(nextSharing: boolean, nextAudience: typeof audience, nextVisible: string[]) {
    setSavingPrivacy(true);
    try {
      await api("/api/me/privacy", { method: "PATCH", body: { activitySharing: nextSharing, activityAudience: nextAudience, activityVisibleTo: nextVisible } });
      await mutateMe();
      toast("Listening activity privacy saved");
    } catch (error) {
      toast((error as Error).message, "error");
      await mutateMe();
    } finally {
      setSavingPrivacy(false);
    }
  }

  return (
    <div className="pb-8">
      <TopBar title="Friends & Jams" showBack={false} />
      <div className="mx-auto max-w-3xl space-y-8 px-4 py-6 sm:px-6">
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card p-5">
          <div>
            <h2 className="text-lg font-bold">Jam status</h2>
            <p role="status" className="text-sm text-subdued">
              {room ? (connection === "live" ? `In a Jam · ${room.members.length} ${room.members.length === 1 ? "participant" : "participants"}` : "Reconnecting to your Jam…")
                : connection === "idle" ? "You’re listening on your own." : "Restoring your Jam…"}
            </p>
          </div>
          {room || connection === "idle" ? (
            <button type="button" className="rounded-full bg-white/10 px-4 py-2 text-sm font-semibold hover:bg-white/20" onClick={() => setJamOpen(true)}>{room ? "Open Jam" : "Jam options"}</button>
          ) : (
            <button type="button" className="rounded-full bg-white/10 px-4 py-2 text-sm font-semibold hover:bg-white/20" onClick={() => void sendJamAction({ type: "leave" })}>Cancel reconnect</button>
          )}
        </section>
        {(incomingJam.length > 0 || outgoingJam.length > 0 || acceptedJam.length > 0) && <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-bold"><MusicNoteIcon size={20} /> Jam requests</h2>
          {incomingJam.map((request) => <div key={request.id} className="flex flex-wrap items-center gap-3 rounded-lg bg-card p-4"><div className="min-w-0 flex-1"><p className="font-semibold">{request.fromName} invited you to Jam</p><p className="text-xs text-subdued">{room ? "Leave your Jam to accept this invite." : "Invites are valid for 30 minutes."}</p></div><button disabled={Boolean(room)} className="rounded-full bg-accent px-4 py-2 text-sm font-bold text-black disabled:opacity-50" onClick={async () => {
            try { await respondToJamRequest(request.id, "accept"); await refreshSocial(); }
            catch (error) { toast((error as Error).message, "error"); void refreshSocial(); }
          }}>Accept</button><button className="rounded-full bg-white/10 px-4 py-2 text-sm font-semibold" onClick={async () => {
            try { await respondToJamRequest(request.id, "decline"); await refreshSocial(); }
            catch (error) { toast((error as Error).message, "error"); }
          }}>Decline</button></div>)}
          {outgoingJam.map((request) => <div key={request.id} className="rounded-lg bg-card p-4 text-sm text-subdued">Jam request sent. Waiting for a response.</div>)}
          {acceptedJam.map((request) => {
            const sent = request.fromUid === me?.user.uid;
            const friend = sent ? accepted.find((contact) => contact.user.uid === request.toUid)?.user.name ?? "Your contact" : request.fromName;
            return <div key={request.id} className="flex flex-wrap items-center gap-3 rounded-lg bg-card p-4">
              <p className="min-w-0 flex-1 text-sm">{sent ? <><strong>{friend}</strong> accepted your Jam request.</> : <>Jam with <strong>{friend}</strong></>}</p>
              <button type="button" className="rounded-full bg-accent px-4 py-2 text-sm font-bold text-black disabled:opacity-50" disabled={Boolean(room)} onClick={async () => {
                try { await joinListeningJam(request.jamId!, "remote"); }
                catch (error) { toast((error as Error).message, "error"); void refreshSocial(); }
              }}>Join Jam</button>
            </div>;
          })}
        </section>}

        <section className="space-y-3">
          <h2 className="text-lg font-bold">Friends’ activity <span className="text-sm font-normal text-subdued">{accepted.length}</span></h2>
          {accepted.length ? accepted.map((contact) => {
            const activity = contact.activity;
            const track = activity ? catalog?.byId.get(activity.trackId) : undefined;
            const pending = outgoingJam.some((request) => request.toUid === contact.user.uid);
            const inRoom = room?.members.some((member) => member.uid === contact.user.uid);
            return <div key={contact.user.uid} className="flex items-center gap-3 rounded-lg bg-card p-3 sm:p-4">
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{contact.user.name}</p>
                {activity && <div className="mt-2 flex items-center gap-2 text-sm text-subdued">
                  <Cover image={track?.cover} className="h-9 w-9 shrink-0 rounded" />
                  <span className="min-w-0 truncate"><span className="text-accent">{activity.playing ? "Listening to" : "Paused"}</span> {track?.title ?? "a song"}{track ? ` · ${track.artists.map((artist) => artist.name).join(", ")}` : ""}</span>
                </div>}
              </div>
              {inRoom ? <span className="shrink-0 text-xs font-semibold text-accent">In your Jam</span> : <button type="button" aria-label={pending ? `Invite pending for ${contact.user.name}` : `Invite ${contact.user.name} to Jam`} disabled={pending || sendingInvite} className="shrink-0 rounded-full bg-white px-3 py-2 text-xs font-bold text-black disabled:opacity-50" onClick={async () => {
                setSendingInvite(true);
                try { await requestListeningJam(contact.user.uid); await refreshSocial(); toast(`Jam request sent to ${contact.user.name}`); }
                catch (error) { toast((error as Error).message, "error"); }
                finally { setSendingInvite(false); }
              }}>{pending ? "Invited" : "Invite to Jam"}</button>}
              <button type="button" aria-label={`Remove ${contact.user.name}`} className="rounded-full p-2 text-subdued hover:text-white" onClick={() => void changeConnection(contact.user.uid, "remove")}><CloseIcon size={18} /></button>
            </div>;
          }) : <div className="rounded-lg bg-card p-5 text-sm text-subdued">No contacts yet. Share your Pepper ID to get started.</div>}
        </section>

        {(incoming.length > 0 || outgoing.length > 0) && <section className="space-y-3">
          <h2 className="text-lg font-bold">Contact requests</h2>
          {incoming.map((contact) => <div key={contact.id} className="flex items-center gap-3 rounded-lg bg-card p-4"><div className="min-w-0 flex-1"><p className="font-semibold">{contact.user.name}</p><p className="text-xs text-subdued">Wants to connect</p></div><button aria-label={`Accept ${contact.user.name}`} className="rounded-full bg-accent p-2 text-black" onClick={() => void changeConnection(contact.user.uid, "accept")}><CheckIcon size={18} /></button><button aria-label={`Decline ${contact.user.name}`} className="rounded-full bg-white/10 p-2 text-white" onClick={() => void changeConnection(contact.user.uid, "decline")}><CloseIcon size={18} /></button></div>)}
          {outgoing.map((contact) => <div key={contact.id} className="rounded-lg bg-card p-4 text-sm text-subdued">Request sent to <span className="text-white">{contact.user.name}</span></div>)}
        </section>}

        <section className="rounded-xl bg-card p-5">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-accent/15 text-accent"><UsersIcon /></div>
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-bold">Your Pepper ID</h2>
              <p className="mt-1 text-sm text-subdued">Share this ID with a friend so they can send you a contact request.</p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <code className="max-w-full break-all rounded bg-black/40 px-3 py-2 text-sm">{me?.user.uid ?? "Loading…"}</code>
                <button type="button" disabled={!me} className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-2 text-sm font-semibold hover:bg-white/20 disabled:opacity-50" onClick={async () => {
                  if (!me) return;
                  try { await navigator.clipboard.writeText(me.user.uid); toast("Pepper ID copied"); }
                  catch { toast("Could not copy Pepper ID", "error"); }
                }}><CopyIcon size={16} /> Copy</button>
              </div>
              <form className="mt-4 flex gap-2" onSubmit={async (event) => {
                event.preventDefault();
                setBusy(true);
                try {
                  const { connection } = await api<{ connection: { status: string } }>("/api/connections", { body: { userId: pepperId.trim() } });
                  setPepperId(""); await refreshSocial();
                  toast(connection.status === "accepted" ? "You’re connected" : "Contact request sent");
                }
                catch (error) { toast((error as Error).message, "error"); }
                finally { setBusy(false); }
              }}>
                <input value={pepperId} onChange={(event) => setPepperId(event.target.value)} placeholder="Enter a friend’s Pepper ID" className="h-11 min-w-0 flex-1 rounded bg-black/40 px-3 text-sm outline-none focus:ring-1 focus:ring-white/30" />
                <button disabled={busy || !pepperId.trim()} className="flex h-11 items-center gap-2 rounded-full bg-white px-4 text-sm font-bold text-black disabled:opacity-50"><UserPlusIcon size={17} /> Connect</button>
              </form>
            </div>
          </div>
        </section>

        <section className="rounded-xl bg-card p-5">
          <div className="flex items-start justify-between gap-4">
            <div><h2 className="text-lg font-bold">Your activity privacy</h2><p className="mt-1 text-sm text-subdued">Choose which accepted contacts can see what you’re playing.</p></div>
            <label className="flex shrink-0 items-center gap-2 text-sm font-semibold"><input aria-label="Share listening activity" type="checkbox" checked={sharing} disabled={!me || savingPrivacy} onChange={(event) => void savePrivacy(event.target.checked, !sharing && !visibleTo.length ? "contacts" : audience, visibleTo)} className="h-5 w-5 accent-[#1ed760]" /> Share</label>
          </div>
          {sharing && <div className="mt-4 space-y-2 border-t border-white/10 pt-4">
            <label className="flex flex-wrap items-center gap-3 text-sm font-semibold">
              Visible to
              <select value={audience} disabled={!me || savingPrivacy} onChange={(event) => void savePrivacy(true, event.target.value === "contacts" ? "contacts" : "selected", visibleTo)} className="rounded bg-surface px-3 py-2">
                <option value="contacts">All accepted contacts</option>
                <option value="selected">Selected contacts</option>
              </select>
            </label>
            {audience === "selected" && (accepted.length ? accepted.map((contact) => <label key={contact.user.uid} className="flex items-center gap-3 rounded bg-black/20 px-3 py-2 text-sm">
              <input type="checkbox" checked={visibleTo.includes(contact.user.uid)} disabled={savingPrivacy} onChange={(event) => {
                const next = event.target.checked ? [...visibleTo, contact.user.uid] : visibleTo.filter((uid) => uid !== contact.user.uid);
                void savePrivacy(true, "selected", next);
              }} className="h-4 w-4 accent-[#1ed760]" /> {contact.user.name}
            </label>) : <p className="text-sm text-subdued">Accept a contact request to choose who can see your activity.</p>)}
          </div>}
        </section>
      </div>
    </div>
  );
}

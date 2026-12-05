"use client";

import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { TopBar } from "@/components/nav/top-bar";
import { PersonAvatar } from "@/components/kit/avatar";
import { Button } from "@/components/kit/button";
import { Plate } from "@/components/kit/plate";
import { ActivityTimeline, type ActivityItem } from "@/components/kit/widgets/activity-timeline";
import { FriendRequests, type RequestRow } from "@/components/kit/widgets/friend-requests";
import { PillToggles } from "@/components/kit/widgets/pill-toggles";
import { ProfileCard, ProfileRow } from "@/components/kit/widgets/profile-card";
import { Cover } from "@/components/ui/cover";
import { activityPrivacy } from "@/lib/activity";
import { api, fetcher } from "@/lib/client/api";
import { joinListeningJam, respondToJamRequest, requestListeningJam, sendJamAction, setJamOpen, useJam } from "@/lib/client/jam";
import { useMe } from "@/lib/client/me";
import { toast } from "@/lib/client/toast";
import { useCatalog } from "@/lib/client/catalog";
import type { JamRequest, ListeningActivity, UserProfile } from "@/lib/types";
import { CheckIcon, CloseIcon, QrCodeIcon, UserPlusIcon, UsersIcon } from "@/components/icons";
import { timeAgo } from "@/lib/util";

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
  const [showQr, setShowQr] = useState(false);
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

  const nameOf = (uid: string) => (social?.connections ?? []).find((contact) => contact.user.uid === uid)?.user.name ?? "Your contact";
  const photoOf = (uid: string) => (social?.connections ?? []).find((contact) => contact.user.uid === uid)?.user.photoURL;

  const requests: RequestRow[] = [
    ...incomingJam.map((request) => ({
      id: request.id,
      name: request.fromName,
      avatar: photoOf(request.fromUid),
      detail: room ? "Invited you to Jam. Leave your Jam to accept." : "Invited you to Jam · valid for 30 minutes",
      accept: {
        label: "Accept",
        disabled: Boolean(room),
        run: async () => {
          try { await respondToJamRequest(request.id, "accept"); await refreshSocial(); }
          catch (error) { toast((error as Error).message, "error"); void refreshSocial(); }
        },
      },
      decline: {
        ariaLabel: `Decline Jam invite from ${request.fromName}`,
        run: async () => {
          try { await respondToJamRequest(request.id, "decline"); await refreshSocial(); }
          catch (error) { toast((error as Error).message, "error"); }
        },
      },
    })),
    ...acceptedJam.map((request) => {
      const mine = request.fromUid === me?.user.uid;
      const friend = mine ? nameOf(request.toUid) : request.fromName;
      return {
        id: request.id,
        name: friend,
        avatar: photoOf(mine ? request.toUid : request.fromUid),
        detail: mine ? "Accepted your Jam request." : "Your Jam together is ready.",
        accept: {
          label: "Join Jam",
          disabled: Boolean(room),
          run: async () => {
            try { await joinListeningJam(request.jamId!, "remote"); }
            catch (error) { toast((error as Error).message, "error"); void refreshSocial(); }
          },
        },
      };
    }),
    ...incoming.map((contact) => ({
      id: contact.id,
      name: contact.user.name,
      avatar: contact.user.photoURL,
      detail: "Wants to connect",
      accept: { label: "Accept", ariaLabel: `Accept ${contact.user.name}`, run: () => changeConnection(contact.user.uid, "accept") },
      decline: { ariaLabel: `Decline ${contact.user.name}`, run: () => changeConnection(contact.user.uid, "decline") },
    })),
  ];
  const sentRequests: RequestRow[] = [
    ...outgoingJam.map((request) => ({ id: request.id, name: nameOf(request.toUid), avatar: photoOf(request.toUid), detail: "Jam request sent. Waiting for a response." })),
    ...outgoing.map((contact) => ({ id: contact.id, name: contact.user.name, avatar: contact.user.photoURL, detail: "Contact request sent" })),
  ];

  const listening: ActivityItem[] = accepted
    .filter((contact) => contact.activity)
    .sort((a, b) => b.activity!.updatedAt - a.activity!.updatedAt)
    .map((contact) => {
      const activity = contact.activity!;
      const track = catalog?.byId.get(activity.trackId);
      return {
        id: contact.user.uid,
        who: contact.user.name,
        text: `${activity.playing ? "Listening to" : "Paused on"} ${track?.title ?? "a song"}${track ? ` · ${track.artists.map((artist) => artist.name).join(", ")}` : ""}`,
        when: activity.playing ? "now" : timeAgo(activity.updatedAt),
        live: activity.playing,
        avatar: <PersonAvatar name={contact.user.name} src={contact.user.photoURL} size={36} />,
        trailing: track && (
          <Link href={`/track/${track.id}`} aria-label={`Open ${track.title}`} className="ow-tap block rounded-cover">
            <Cover image={track.cover} className="h-11 w-11" />
          </Link>
        ),
      };
    });

  const copied = (ok: boolean) => (ok ? toast("Pepper ID copied") : toast("Could not copy Pepper ID", "error"));

  return (
    <div className="pb-8">
      <TopBar showBack={false}>
        <h1 className="truncate text-2xl font-semibold">Friends &amp; Jams</h1>
      </TopBar>
      <div className="mx-auto grid max-w-5xl grid-cols-1 items-start gap-4 px-4 py-4 sm:px-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <div className="min-w-0 space-y-4">
          <Plate as="section" className="flex flex-wrap items-center justify-between gap-3 p-5">
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold">Jam status</h2>
              <p role="status" className="mt-0.5 flex items-center gap-2 text-[13px] text-subdued">
                {room && connection === "live" && <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-accent" />}
                {room ? (connection === "live" ? `In a Jam · ${room.members.length} ${room.members.length === 1 ? "participant" : "participants"}` : "Reconnecting to your Jam…")
                  : connection === "idle" ? "You’re listening on your own." : "Restoring your Jam…"}
              </p>
            </div>
            {room || connection === "idle" ? (
              <Button onClick={() => setJamOpen(true)}>{room ? "Open Jam" : "Jam options"}</Button>
            ) : (
              <Button onClick={() => void sendJamAction({ type: "leave" })}>Cancel reconnect</Button>
            )}
          </Plate>

          <FriendRequests title="Requests" incoming={requests} sent={sentRequests} loading={!social} />

          <ActivityTimeline title="Friends’ activity" items={listening} empty={social ? "Nobody is sharing what they’re playing right now." : "Loading…"} />

          <section aria-labelledby="friends-heading">
            <div className="flex items-baseline gap-2 px-1 pb-2 pt-2">
              <h2 id="friends-heading" className="text-lg font-semibold">Friends</h2>
              <span className="meta text-xs text-subdued">{accepted.length}</span>
            </div>
            {accepted.length ? (
              <ul className="space-y-2">
                {accepted.map((contact) => {
                  const pending = outgoingJam.some((request) => request.toUid === contact.user.uid);
                  const inRoom = room?.members.some((member) => member.uid === contact.user.uid);
                  return (
                    <ProfileRow
                      key={contact.user.uid}
                      name={contact.user.name}
                      avatar={contact.user.photoURL}
                      id={contact.user.uid}
                      onCopy={copied}
                      actions={
                        <>
                          {inRoom ? (
                            <span className="text-xs font-semibold text-accent">In your Jam</span>
                          ) : (
                            <Button
                              size="sm"
                              aria-label={pending ? `Invite pending for ${contact.user.name}` : `Invite ${contact.user.name} to Jam`}
                              disabled={pending || sendingInvite}
                              onClick={async () => {
                                setSendingInvite(true);
                                try { await requestListeningJam(contact.user.uid); await refreshSocial(); toast(`Jam request sent to ${contact.user.name}`); }
                                catch (error) { toast((error as Error).message, "error"); }
                                finally { setSendingInvite(false); }
                              }}
                            >
                              {pending ? "Pending" : "Invite"}
                            </Button>
                          )}
                          <button type="button" aria-label={`Remove ${contact.user.name}`} className="ow-tap grid h-8 w-8 place-items-center rounded-full text-subdued" onClick={() => void changeConnection(contact.user.uid, "remove")}>
                            <CloseIcon size={16} />
                          </button>
                        </>
                      }
                    />
                  );
                })}
              </ul>
            ) : (
              <Plate className="p-5 text-[13px] text-subdued">No contacts yet. Share your Pepper ID to get started.</Plate>
            )}
          </section>
        </div>

        <div className="min-w-0 space-y-4">
          <ProfileCard
            name={me?.user.name ?? "You"}
            avatar={me?.user.photoURL}
            detail="Share your Pepper ID so a friend can ask to connect."
            id={me?.user.uid}
            onCopy={copied}
            actions={
              <Button size="sm" disabled={!me} aria-expanded={showQr} onClick={() => setShowQr((open) => !open)} icon={<QrCodeIcon size={15} />}>
                {showQr ? "Hide QR code" : "Show QR code"}
              </Button>
            }
          >
            <div className="px-2 pb-2">
              {showQr && me && (
                <div className="mt-3 flex flex-col items-center gap-2">
                  <QRCodeSVG value={me.user.uid} size={176} marginSize={3} title="Your Pepper ID as a QR code" className="rounded-control" />
                  <p className="text-xs text-subdued">A friend scans this to read your ID.</p>
                </div>
              )}
              <form className="mt-4 flex flex-wrap gap-2" onSubmit={async (event) => {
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
                <input value={pepperId} onChange={(event) => setPepperId(event.target.value)} aria-label="Friend’s Pepper ID" placeholder="Enter a friend’s Pepper ID" className="field h-10 min-w-0 flex-1 basis-48 px-3 text-sm" />
                <Button type="submit" disabled={busy || !pepperId.trim()} icon={<UserPlusIcon size={16} />}>Connect</Button>
              </form>
            </div>
          </ProfileCard>

          <Plate as="section" className="p-5">
            <h2 className="text-[15px] font-semibold">Your activity privacy</h2>
            <p className="mt-1 text-[13px] text-subdued">Choose which accepted contacts can see what you’re playing.</p>
            <PillToggles
              control="checkbox"
              label="Sharing"
              className="mt-3"
              items={[{ id: "share", label: "Share listening activity", icon: sharing ? <CheckIcon size={16} /> : <UsersIcon size={18} />, pressed: sharing, disabled: !me || savingPrivacy, onToggle: () => void savePrivacy(!sharing, !sharing && !visibleTo.length ? "contacts" : audience, visibleTo) }]}
            />
            {sharing && (
              <div className="mt-4 space-y-3 border-t border-hair pt-4">
                <label className="flex flex-wrap items-center justify-between gap-3 text-sm font-semibold">
                  Visible to
                  <select value={audience} disabled={!me || savingPrivacy} onChange={(event) => void savePrivacy(true, event.target.value === "contacts" ? "contacts" : "selected", visibleTo)} className="field h-10 w-auto px-3 text-sm">
                    <option value="contacts">All accepted contacts</option>
                    <option value="selected">Selected contacts</option>
                  </select>
                </label>
                {audience === "selected" && (accepted.length ? (
                  <PillToggles
                    control="checkbox"
                    label="Contacts who can see your activity"
                    className="flex-wrap [&>*]:basis-36"
                    items={accepted.map((contact) => {
                      const on = visibleTo.includes(contact.user.uid);
                      return {
                        id: contact.user.uid,
                        label: contact.user.name,
                        icon: on ? <CheckIcon size={15} /> : <PersonAvatar name={contact.user.name} src={contact.user.photoURL} size={22} />,
                        pressed: on,
                        disabled: savingPrivacy,
                        onToggle: () => void savePrivacy(true, "selected", on ? visibleTo.filter((uid) => uid !== contact.user.uid) : [...visibleTo, contact.user.uid]),
                      };
                    })}
                  />
                ) : <p className="text-[13px] text-subdued">Accept a contact request to choose who can see your activity.</p>)}
              </div>
            )}
          </Plate>
        </div>
      </div>
    </div>
  );
}

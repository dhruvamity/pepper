"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import { CheckIcon, ClockIcon, UserPlusIcon, UsersIcon } from "@/components/icons";
import { PersonAvatar } from "@/components/kit/avatar";
import { Button, buttonClass } from "@/components/kit/button";
import { Plate } from "@/components/kit/plate";
import { TopBar } from "@/components/nav/top-bar";
import { Section } from "@/components/ui/cards";
import { EmptyState, PageSkeleton } from "@/components/ui/collection";
import { ArtistCard, PlaylistCard } from "@/components/ui/media";
import { api, fetcher } from "@/lib/client/api";
import { useCatalog } from "@/lib/client/catalog";
import { toast } from "@/lib/client/toast";
import type { Playlist } from "@/lib/types";

interface Profile {
  user: { uid: string; name: string; photoURL?: string; createdAt: number };
  self: boolean;
  status: "pending" | "accepted" | "declined" | null;
  requestedBy: string | null;
  private: boolean;
  topArtists: string[];
  playlists: Playlist[];
}

const chip = "inline-flex h-10 items-center gap-1.5 rounded-full bg-well px-4 text-sm font-semibold shadow-rim";

/** A listener's page: who they are, what they play most and the playlists they've made public. */
export function UserView() {
  const { id } = useParams<{ id: string }>();
  const { catalog } = useCatalog();
  const { mutate } = useSWRConfig();
  const { data, error, isLoading, mutate: refresh } = useSWR<Profile>(`/api/users/${encodeURIComponent(id)}`, fetcher, { shouldRetryOnError: false });
  const [busy, setBusy] = useState(false);
  if (error)
    return (
      <>
        <TopBar />
        <EmptyState title="Listener not found" body={(error as Error).message} />
      </>
    );
  if (!data || isLoading) return <PageSkeleton />;
  const { user } = data;
  const artists = data.topArtists.map((a) => catalog?.artists.get(a)).filter(Boolean);
  const joined = new Date(user.createdAt).toLocaleDateString(undefined, { month: "long", year: "numeric" });
  const change = async (method: "POST" | "PATCH", done: (status: string) => string) => {
    setBusy(true);
    try {
      const { connection } = await api<{ connection?: { status: string } }>("/api/connections", method === "PATCH" ? { method, body: { userId: user.uid, action: "accept" } } : { body: { userId: user.uid } });
      await Promise.all([refresh(), mutate("/api/connections")]);
      toast(done(connection?.status ?? "accepted"));
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="pb-10">
      <TopBar title={user.name} color="var(--color-accent)" />
      <div className="px-2 sm:px-4">
        <Plate hue="var(--color-accent)" glow={0.4} grain className="flex flex-col items-center gap-5 p-5 text-center sm:flex-row sm:items-end sm:gap-6 sm:p-6 sm:text-left">
          <PersonAvatar name={user.name} src={user.photoURL} size={144} className="shadow-float ring-4 ring-sel" />
          <div className="min-w-0 flex-1">
            <span className="eyebrow text-essential/75!">Profile</span>
            <h1 className="mt-1 text-balance break-words text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl">{user.name}</h1>
            <p className="meta mt-2 text-[13px] text-essential/75">
              {data.playlists.length} public playlist{data.playlists.length === 1 ? "" : "s"} · Joined {joined}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2 sm:justify-start">
              {data.self ? (
                <Link href="/friends" className={buttonClass()}>
                  Profile settings
                </Link>
              ) : data.status === "accepted" ? (
                <>
                  <span className={chip}>
                    <CheckIcon size={15} className="text-success" /> Contact
                  </span>
                  <Link href="/friends" className={buttonClass({ variant: "ghost" })}>
                    <UsersIcon size={16} /> Friends &amp; Jams
                  </Link>
                </>
              ) : data.status === "pending" && data.requestedBy === user.uid ? (
                <Button variant="primary" disabled={busy} onClick={() => void change("PATCH", () => `You’re connected with ${user.name}`)} icon={<CheckIcon size={16} />}>
                  Accept request
                </Button>
              ) : data.status === "pending" ? (
                <span className={`${chip} text-subdued`}>
                  <ClockIcon size={15} /> Request sent
                </span>
              ) : (
                <Button variant="primary" disabled={busy} onClick={() => void change("POST", (status) => (status === "accepted" ? `You’re connected with ${user.name}` : `Contact request sent to ${user.name}`))} icon={<UserPlusIcon size={16} />}>
                  Connect
                </Button>
              )}
            </div>
          </div>
        </Plate>
      </div>
      {data.private ? (
        <EmptyState title="This profile is private" body={`${user.name} only shares their profile with contacts.`} />
      ) : (
        <>
          {artists.length > 0 && (
            <Section title="Top artists" subtitle={data.self ? "Based on your listening. Hide this from your Friends page." : `What ${user.name} plays most`}>
              {artists.map((a) => (
                <ArtistCard key={a!.id} artist={a!} />
              ))}
            </Section>
          )}
          {data.playlists.length > 0 ? (
            <Section title="Public playlists">
              {data.playlists.map((p) => (
                <PlaylistCard key={p.id} playlist={p} />
              ))}
            </Section>
          ) : (
            !artists.length && <p className="px-6 py-10 text-center text-sm text-subdued">{data.self ? "Make a playlist public from its options menu and it will show up here." : "Nothing public here yet."}</p>
          )}
        </>
      )}
    </div>
  );
}

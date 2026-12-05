"use client";

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useSWRConfig } from "swr";
import useSWR from "swr";
import { EditIcon, HeartIcon, MoreIcon, TrashIcon, HistoryIcon, UsersIcon } from "@/components/icons";
import { PersonAvatar } from "@/components/kit/avatar";
import { Button } from "@/components/kit/button";
import { Plate } from "@/components/kit/plate";
import { ActivityTimeline } from "@/components/kit/widgets/activity-timeline";
import { ActionBar, CollectionHeader, CollectionTopBar, EmptyState, PageSkeleton, TrackTable, useTracks } from "@/components/ui/collection";
import { Collage } from "@/components/ui/cover";
import { IconButton } from "@/components/ui/play-button";
import { Sheet, SheetItem } from "@/components/ui/sheet";
import { TrackRow } from "@/components/ui/track-row";
import { api, fetcher } from "@/lib/client/api";
import { useCatalog } from "@/lib/client/catalog";
import { setJamOpen, startListeningJam, useJam } from "@/lib/client/jam";
import { useLibraryActions, useMe, usePlaylistActions } from "@/lib/client/me";
import { toast } from "@/lib/client/toast";
import type { Playlist } from "@/lib/types";
import { formatLongDuration, timeAgo } from "@/lib/util";

export default function PlaylistPage() {
  const { deletePlaylist, updatePlaylist } = usePlaylistActions();
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: me } = useMe();
  const { catalog } = useCatalog();
  const jam = useJam((s) => s.room);
  const { data, error } = useSWR<{ playlist: Playlist }>(`/api/playlists/${id}`, fetcher);
  const { data: social } = useSWR<{ connections: { status: string; user: { uid: string; name: string } }[] }>("/api/connections", fetcher);
  const { mutate } = useSWRConfig();
  const { isPlaylistSaved, toggleSavePlaylist } = useLibraryActions();
  // Shared playlists come with the catalog, so they open instantly.
  const p = error ? undefined : data?.playlist ?? me?.playlists.find((x) => x.id === id) ?? catalog?.playlists.get(id);
  const tracks = useTracks(p?.trackIds);
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [filter, setFilter] = useState("");
  const [manage, setManage] = useState(false);
  if (!p && !error) return <PageSkeleton />;
  if (!p) return <EmptyState title="Playlist not found" />;
  const owner = p.ownerUid === me?.user.uid;
  const collaborator = Boolean(p.collaboratorUids?.includes(me?.user.uid ?? "") || p.collaborators?.some((item) => item.uid === me?.user.uid));
  const own = owner || collaborator || Boolean(p.shared && me?.user.isAdmin);
  const color = tracks[0]?.cover?.color ?? "";
  const ctx = { type: "playlist" as const, id: p.id, name: p.name, href: `/playlist/${p.id}` };
  const total = tracks.reduce((a, t) => a + t.durationMs, 0);
  const suggestions =
    own && catalog && filter.trim()
      ? catalog
          .search(filter)
          .tracks.filter((tid) => !p.trackIds.includes(tid))
          .slice(0, 8)
          .map((tid) => catalog.byId.get(tid)!)
      : [];

  const invitable = (social?.connections ?? []).filter((contact) => contact.status === "accepted" && !p.collaboratorUids?.includes(contact.user.uid) && !p.collaborators?.some((person) => person.uid === contact.user.uid));
  const changeCollaborator = async (method: "POST" | "DELETE", uid: string) => {
    try {
      const { playlist } = await api<{ playlist: Playlist }>(`/api/playlists/${p.id}/collaborators`, { method, body: { uid } });
      await mutate(`/api/playlists/${p.id}`, { playlist }, { revalidate: false });
      await mutate("/api/me");
    } catch (e) {
      toast((e as Error).message, "error");
    }
  };

  return (
    <div>
      <CollectionTopBar title={p.name} color={color} ctx={ctx} ids={p.trackIds} />
      <CollectionHeader
        color={color}
        kind="Playlist"
        title={p.name}
        description={p.description}
        art={<Collage images={tracks.slice(0, 4).map((t) => t.cover)} className="aspect-square w-full" />}
        meta={
          <>
            {!!p.collaborators?.length && (
              <span className="mr-1.5 flex -space-x-2">
                {[{ uid: p.ownerUid, name: p.ownerName }, ...p.collaborators].slice(0, 5).map((person) => (
                  <PersonAvatar key={person.uid} name={person.name} size={26} className="ring-2 ring-surface" />
                ))}
              </span>
            )}
            {!p.shared && (
              <span className="font-semibold">
                {p.ownerName}
                {!!p.collaborators?.length && ` with ${p.collaborators.map((person) => person.name).join(", ")}`}
              </span>
            )}
            <span className="meta text-essential/70">
              {!p.shared && "· "}
              {tracks.length} song{tracks.length === 1 ? "" : "s"}
              {total > 0 && `, ${formatLongDuration(total)}`}
            </span>
          </>
        }
      />
      <ActionBar
        ctx={ctx}
        ids={p.trackIds}
        extra={
          <>
            {p.shared && p.ownerUid !== me?.user.uid && (
              <IconButton large label={isPlaylistSaved(p.id) ? "Remove from Your Library" : "Save to Your Library"} dot={false} active={isPlaylistSaved(p.id)} onClick={() => toggleSavePlaylist(p.id)}>
                <HeartIcon filled={isPlaylistSaved(p.id)} size={26} />
              </IconButton>
            )}
            {tracks.length > 0 && (
              <IconButton
                large
                label={jam ? "Open Jam" : "Start a Jam"}
                active={Boolean(jam)}
                onClick={() => {
                  if (jam) setJamOpen(true);
                  else void startListeningJam(tracks.map((track) => track.id)).catch((error: Error) => toast(error.message, "error"));
                }}
              >
                <UsersIcon size={27} />
              </IconButton>
            )}
            {own && (
              <IconButton large label="Playlist options" onClick={() => setMenu(true)}>
                <MoreIcon size={28} />
              </IconButton>
            )}
          </>
        }
      />
      {tracks.length ? <TrackTable tracks={tracks} ctx={ctx} playlistId={own ? p.id : undefined} /> : <p className="px-6 text-sm text-subdued">This playlist is empty.</p>}

      {!!p.history?.length && (
        <Plate className="mx-2 mt-8 sm:mx-4">
          <details>
            <summary className="ow-tap flex cursor-pointer list-none items-center gap-2 rounded-card px-5 py-4 text-sm font-semibold">
              <HistoryIcon size={18} className="text-accent" /> Recent changes
            </summary>
            <ActivityTimeline
              framed={false}
              className="px-5 pb-4"
              items={[...p.history]
                .reverse()
                .slice(0, 10)
                .map((entry, index) => ({
                  id: `${entry.at}-${index}`,
                  who: entry.actorName,
                  text: entry.action,
                  when: (
                    <time dateTime={new Date(entry.at).toISOString()} title={new Date(entry.at).toLocaleString()}>
                      {timeAgo(entry.at)}
                    </time>
                  ),
                  avatar: <PersonAvatar name={entry.actorName} size={36} />,
                }))}
            />
          </details>
        </Plate>
      )}

      {own && (
        <div className="mt-8 border-t border-hair px-4 pt-6 sm:px-6">
          <h2 className="text-xl font-semibold">Let&apos;s find something for your playlist</h2>
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Search for songs" aria-label="Search for songs" className="field mt-3 h-11 max-w-md px-4 text-sm" />
          <div className="-mx-2 mt-3">
            {suggestions.map((t) => (
              <div key={t.id} className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <TrackRow track={t} showAlbum={false} onPlay={() => updatePlaylist(p.id, { add: [t.id] }).then(() => toast(`Added to ${p.name}`))} />
                </div>
                <Button size="sm" variant="ghost" onClick={() => updatePlaylist(p.id, { add: [t.id] }).then(() => toast(`Added to ${p.name}`))}>
                  Add
                </Button>
              </div>
            ))}
          </div>
        </div>
      )}

      <Sheet open={menu} onClose={() => setMenu(false)} label="Playlist options">
        <div className="py-2">
          <SheetItem
            icon={<EditIcon />}
            onClick={() => {
              setName(p.name);
              setDesc(p.description ?? "");
              setMenu(false);
              setEditing(true);
            }}
          >
            Edit details
          </SheetItem>
          {owner && !p.shared && <SheetItem icon={<UsersIcon size={20} />} onClick={() => { setMenu(false); setManage(true); }}>Manage collaborators</SheetItem>}
          {owner && <SheetItem
            danger
            icon={<TrashIcon />}
            onClick={async () => {
              setMenu(false);
              if (!confirm(`Delete “${p.name}”?`)) return;
              await deletePlaylist(p.id);
              toast("Playlist deleted");
              router.push("/library");
            }}
          >
            Delete playlist
          </SheetItem>}
        </div>
      </Sheet>
      <Sheet open={manage} onClose={() => setManage(false)} label="Manage collaborators">
        <div className="space-y-4 p-5">
          <div>
            <h2 className="text-xl font-semibold">Collaborators</h2>
            <p className="mt-1 text-sm text-subdued">Accepted contacts can add, remove and reorder songs. Only you can manage access or delete this playlist.</p>
          </div>
          {p.collaborators?.length ? (
            <ul className="space-y-2">
              {p.collaborators.map((person) => (
                <li key={person.uid} className="flex items-center gap-3 rounded-control bg-well px-3 py-2">
                  <PersonAvatar name={person.name} size={32} />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium">{person.name}</span>
                  <Button size="sm" variant="ghost" onClick={() => void changeCollaborator("DELETE", person.uid)}>
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-subdued">No collaborators yet.</p>
          )}
          <div className="space-y-2 border-t border-hair pt-4">
            <h3 className="eyebrow">Invite a contact</h3>
            {invitable.map((contact) => (
              <div key={contact.user.uid} className="flex items-center gap-3 rounded-control bg-well px-3 py-2">
                <PersonAvatar name={contact.user.name} size={32} />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{contact.user.name}</span>
                <Button size="sm" onClick={() => void changeCollaborator("POST", contact.user.uid)}>
                  Invite
                </Button>
              </div>
            ))}
            {!invitable.length && <p className="text-sm text-subdued">Connect with someone on the Friends page first.</p>}
          </div>
        </div>
      </Sheet>
      <Sheet open={editing} onClose={() => setEditing(false)} label="Edit details">
        <form
          className="space-y-3 p-5"
          onSubmit={async (e) => {
            e.preventDefault();
            await updatePlaylist(p.id, { name: name.trim() || p.name, description: desc });
            setEditing(false);
            toast("Playlist updated");
          }}
        >
          <h2 className="text-xl font-semibold">Edit details</h2>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={100} className="field h-11 px-3.5" placeholder="Name" aria-label="Playlist name" />
          <textarea value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={300} rows={3} className="field p-3.5" placeholder="Add an optional description" aria-label="Playlist description" />
          <div className="flex justify-end">
            <Button type="submit" variant="primary" size="lg">
              Save
            </Button>
          </div>
        </form>
      </Sheet>
    </div>
  );
}

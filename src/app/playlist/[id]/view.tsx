"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { useSWRConfig } from "swr";
import useSWR from "swr";
import { EditIcon, GlobeIcon, HeartIcon, HistoryIcon, LinkIcon, LockIcon, MoreIcon, ShareIcon, TrashIcon, UsersIcon } from "@/components/icons";
import { PersonAvatar } from "@/components/kit/avatar";
import { Button, buttonClass } from "@/components/kit/button";
import { cx } from "@/components/kit/cx";
import { Plate } from "@/components/kit/plate";
import { ActivityTimeline } from "@/components/kit/widgets/activity-timeline";
import { ActionBar, CollectionHeader, CollectionTopBar, EmptyState, PageSkeleton, TrackTable, useTracks } from "@/components/ui/collection";
import { Collage, Cover } from "@/components/ui/cover";
import { IconButton } from "@/components/ui/play-button";
import { Sheet, SheetItem } from "@/components/ui/sheet";
import { TrackRow } from "@/components/ui/track-row";
import { api, fetcher, uploadBlob } from "@/lib/client/api";
import { useCatalog } from "@/lib/client/catalog";
import { setJamOpen, startListeningJam, useJam } from "@/lib/client/jam";
import { useLibraryActions, useMe, usePlaylistActions } from "@/lib/client/me";
import { shareLink } from "@/lib/client/player/radio";
import { toast } from "@/lib/client/toast";
import { playlistIsLinkable, VISIBILITY_LABEL } from "@/lib/playlists";
import type { Playlist } from "@/lib/types";
import { formatLongDuration, timeAgo } from "@/lib/util";

function visibilityIcon(level: "private" | "link" | "public", size = 20) {
  const Glyph = level === "public" ? GlobeIcon : level === "link" ? LinkIcon : LockIcon;
  return <Glyph size={size} />;
}

export function PlaylistView() {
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
  const [visibility, setVisibility] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const applyCover = async (body: { uploadId?: string; cover: unknown }) => {
    const { playlist } = await api<{ playlist: Playlist }>(`/api/playlists/${id}/cover`, { method: "PATCH", body });
    await mutate(`/api/playlists/${id}`, { playlist }, { revalidate: false });
    await mutate("/api/me");
    if (playlist.shared) await mutate("/api/catalog");
  };
  const uploadCover = async (file: File) => {
    setCoverBusy(true);
    try {
      const { processCover } = await import("@/lib/client/upload/process");
      const asset = await processCover(file);
      const presign = await api<{ uploadId?: string; cover: Record<"sm" | "lg", { provider: string; key: string; upload: { url: string; method: string; headers: Record<string, string> } | null }> }>(`/api/playlists/${id}/cover`, {
        body: { hash: asset.hash, ext: asset.ext, sm: { size: asset.sm.size }, lg: { size: asset.lg.size } },
      });
      for (const size of ["sm", "lg"] as const) if (presign.cover[size].upload) await uploadBlob(presign.cover[size].upload!, asset[size]);
      await applyCover({ uploadId: presign.uploadId, cover: { sm: { provider: presign.cover.sm.provider, key: presign.cover.sm.key, size: asset.sm.size }, lg: { provider: presign.cover.lg.provider, key: presign.cover.lg.key, size: asset.lg.size }, color: asset.color } });
      URL.revokeObjectURL(asset.previewUrl);
      toast("Cover updated");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setCoverBusy(false);
    }
  };
  const removeCover = async () => {
    setCoverBusy(true);
    try {
      await applyCover({ cover: null });
      toast("Back to the collage");
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setCoverBusy(false);
    }
  };
  if (!p && !error) return <PageSkeleton />;
  if (!p) return <EmptyState title="Playlist not found" />;
  const owner = p.ownerUid === me?.user.uid;
  const collaborator = Boolean(p.collaboratorUids?.includes(me?.user.uid ?? "") || p.collaborators?.some((item) => item.uid === me?.user.uid));
  const own = owner || collaborator || Boolean(p.shared && me?.user.isAdmin);
  const linkable = playlistIsLinkable(p);
  const color = p.cover?.color ?? tracks[0]?.cover?.color ?? "";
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
        art={p.cover ? <Cover image={p.cover} size="lg" eager className="aspect-square w-full" /> : <Collage images={tracks.slice(0, 4).map((t) => t.cover)} className="aspect-square w-full" />}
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
                <Link href={`/user/${p.ownerUid}`} className="hover:underline">
                  {p.ownerName}
                </Link>
                {!!p.collaborators?.length && ` with ${p.collaborators.map((person) => person.name).join(", ")}`}
              </span>
            )}
            <span className="meta text-essential/70">
              {!p.shared && "· "}
              {tracks.length} song{tracks.length === 1 ? "" : "s"}
              {total > 0 && `, ${formatLongDuration(total)}`}
              {!p.shared && p.visibility && p.visibility !== "private" && ` · ${p.visibility === "public" ? "Public" : "Link"}`}
            </span>
          </>
        }
      />
      <ActionBar
        ctx={ctx}
        ids={p.trackIds}
        extra={
          <>
            {linkable && !owner && !collaborator && (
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
            {linkable && (
              <IconButton large label="Share playlist" onClick={() => void shareLink(`/playlist/${p.id}`, p.name)}>
                <ShareIcon size={26} />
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
          {owner && !p.shared && <SheetItem icon={visibilityIcon(p.visibility ?? "private")} onClick={() => { setMenu(false); setVisibility(true); }}>
            Who can see this
            <span className="block text-xs font-normal text-subdued">{VISIBILITY_LABEL[p.visibility ?? "private"].title}</span>
          </SheetItem>}
          {linkable && <SheetItem icon={<ShareIcon size={20} />} onClick={() => { setMenu(false); void shareLink(`/playlist/${p.id}`, p.name); }}>Share link</SheetItem>}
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
      <Sheet open={visibility} onClose={() => setVisibility(false)} label="Who can see this playlist">
        <div className="space-y-2 p-5">
          <h2 className="pb-1 text-xl font-semibold">Who can see this playlist</h2>
          {(["private", "link", "public"] as const).map((level) => {
            const on = (p.visibility ?? "private") === level;
            return (
              <button
                key={level}
                type="button"
                aria-pressed={on}
                onClick={async () => {
                  setVisibility(false);
                  if (on) return;
                  try {
                    await updatePlaylist(p.id, { visibility: level });
                    toast(level === "private" ? "Playlist is private again" : level === "link" ? "Anyone with the link can open it" : "Playlist is public");
                  } catch (e) {
                    toast((e as Error).message, "error");
                  }
                }}
                className={cx("flex w-full items-center gap-4 rounded-control px-4 py-3 text-left", on ? "bg-sel shadow-[inset_0_0_0_1px_var(--color-accent)]" : "bg-well shadow-[inset_0_0_0_1px_var(--color-hair)]")}
              >
                <span aria-hidden className={on ? "text-accent" : "text-subdued"}>
                  {visibilityIcon(level)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{VISIBILITY_LABEL[level].title}</span>
                  <span className="block text-xs text-subdued">{VISIBILITY_LABEL[level].body}</span>
                </span>
              </button>
            );
          })}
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
          {(owner || (p.shared && me?.user.isAdmin)) && (
            <div className="flex items-center gap-4">
              <div className="h-20 w-20 shrink-0 overflow-hidden rounded-cover">
                {p.cover ? <Cover image={p.cover} className="h-full w-full" /> : <Collage images={tracks.slice(0, 4).map((t) => t.cover)} className="h-full w-full" />}
              </div>
              <div className="flex flex-wrap gap-2">
                <label className={cx(buttonClass({ variant: "neutral", size: "sm" }), "cursor-pointer focus-within:ring-2 focus-within:ring-accent", coverBusy && "opacity-50")}>
                  {coverBusy ? "Uploading…" : "Change cover"}
                  <input type="file" accept="image/*" className="sr-only" disabled={coverBusy} onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void uploadCover(file); }} />
                </label>
                {p.cover && (
                  <Button size="sm" variant="ghost" disabled={coverBusy} onClick={() => void removeCover()}>
                    Use collage
                  </Button>
                )}
              </div>
            </div>
          )}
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

"use client";

import { useRouter } from "next/navigation";
import { useCatalog } from "@/lib/client/catalog";
import { setJamOpen, startListeningJam, useJam } from "@/lib/client/jam";
import { useLibraryActions, useMe, usePlaylistActions } from "@/lib/client/me";
import { useAppMode } from "@/lib/client/mode";
import { shareLink, startRadio } from "@/lib/client/player/radio";
import { usePlayer } from "@/lib/client/player/store";
import { toast } from "@/lib/client/toast";
import { useUI } from "@/lib/client/ui";
import { AlbumIcon, ArtistIcon, CheckCircleIcon, EditIcon, HeartIcon, InfoIcon, MusicNoteIcon, PlusCircleIcon, PlusIcon, QueueIcon, RadioIcon, ShareIcon, SpeakerIcon, TimerIcon, TrashIcon, UsersIcon } from "../../icons";
import { useAlexaPlayback } from "../../player/alexa-playback";
import { Cover } from "../cover";
import { Sheet, SheetItem } from "../sheet";

export function TrackMenuSheet() {
  const alexa = useAlexaPlayback();
  const { updatePlaylist } = usePlaylistActions();
  const menu = useUI((s) => s.trackMenu);
  const jam = useJam((s) => s.room);
  const close = useUI((s) => s.closeTrackMenu);
  const openAdd = useUI((s) => s.openAddToPlaylist);
  const openCredits = useUI((s) => s.openCredits);
  const { catalog } = useCatalog();
  const { data: me } = useMe();
  // Salt's soundscapes aren't library records, so there is nothing to edit.
  const salt = useAppMode((s) => s.mode === "salt");
  const { isLiked, toggleLike } = useLibraryActions();
  const router = useRouter();
  const t = menu ? catalog?.byId.get(menu.trackId) : undefined;
  if (!menu || !t) return <Sheet open={false} onClose={close} label="Song options">{null}</Sheet>;
  const liked = isLiked(t.id);
  const ownPlaylist = menu.playlistId && me?.playlists.some((p) => p.id === menu.playlistId);
  const go = (href: string) => {
    close();
    router.push(href);
  };

  return (
    <Sheet open onClose={close} label={`Options for ${t.title}`}>
      <div className="flex items-center gap-3 border-b border-line px-5 py-4">
        <Cover image={t.cover} className="h-14 w-14 shrink-0" />
        <div className="min-w-0">
          <div className="truncate font-display text-lg font-semibold">{t.title}</div>
          <div className="truncate text-sm text-subdued">{t.artists.map((a) => a.name).join(", ")}</div>
        </div>
      </div>
      <div className="py-2">
        {alexa.available && <SheetItem icon={<SpeakerIcon size={20} />} onClick={() => { close(); alexa.open(t); }}>Play on Alexa</SheetItem>}
        <SheetItem
          icon={liked ? <CheckCircleIcon className="text-accent" /> : <HeartIcon />}
          onClick={() => {
            toggleLike(t.id);
            close();
          }}
        >
          {liked ? "Remove from Liked Songs" : "Add to Liked Songs"}
        </SheetItem>
        <SheetItem icon={<PlusCircleIcon />} onClick={() => openAdd([t.id])}>
          Add to playlist
        </SheetItem>
        {ownPlaylist && (
          <SheetItem
            icon={<TrashIcon />}
            onClick={async () => {
              close();
              await updatePlaylist(menu.playlistId!, { remove: [t.id] });
              toast("Removed from playlist");
            }}
          >
            Remove from this playlist
          </SheetItem>
        )}
        <SheetItem
          icon={<QueueIcon />}
          onClick={() => {
            usePlayer.getState().addToQueue([t.id]);
            if (!jam) toast("Added to queue");
            close();
          }}
        >
          {jam ? "Add to Jam queue" : "Add to queue"}
        </SheetItem>
        {!jam && (
          <SheetItem icon={<UsersIcon size={20} />} onClick={() => {
            close();
            void startListeningJam([t.id]).catch((error: Error) => toast(error.message, "error"));
          }}>Start a Jam</SheetItem>
        )}
        {jam && <SheetItem icon={<UsersIcon size={20} />} onClick={() => { close(); setJamOpen(true); }}>Open Jam</SheetItem>}
        <SheetItem
          icon={<PlusIcon />}
          onClick={() => {
            usePlayer.getState().playNext([t.id]);
            if (!jam) toast("Playing next");
            close();
          }}
        >
          Play next
        </SheetItem>
        <SheetItem
          icon={<RadioIcon />}
          onClick={() => {
            close();
            startRadio(t.id, t.title);
          }}
        >
          Go to song radio
        </SheetItem>
        <SheetItem
          icon={<TimerIcon size={20} />}
          onClick={() => {
            close();
            useUI.getState().setPlaybackSettingsOpen(true);
          }}
        >
          Sleep timer &amp; playback
        </SheetItem>
        <SheetItem icon={<AlbumIcon />} onClick={() => go(`/album/${t.album.id}`)}>
          View album
        </SheetItem>
        {t.artists.map((a) => (
          <SheetItem key={a.id} icon={<ArtistIcon />} onClick={() => go(`/artist/${a.id}`)}>
            View {a.name}
          </SheetItem>
        ))}
        <SheetItem icon={<MusicNoteIcon />} onClick={() => go(`/track/${t.id}`)}>
          Song page &amp; lyrics
        </SheetItem>
        <SheetItem icon={<InfoIcon />} onClick={() => openCredits(t.id)}>
          Show credits
        </SheetItem>
        <SheetItem
          icon={<ShareIcon />}
          onClick={() => {
            close();
            shareLink(`/track/${t.id}`, t.title);
          }}
        >
          Share
        </SheetItem>
        {me?.user.isAdmin && !salt && (
          <SheetItem icon={<EditIcon />} onClick={() => go(`/admin/library?edit=${t.id}`)}>
            Edit details (admin)
          </SheetItem>
        )}
      </div>
    </Sheet>
  );
}

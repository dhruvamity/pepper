"use client";

import { useState } from "react";
import { useMe, usePlaylistActions } from "@/lib/client/me";
import { toast } from "@/lib/client/toast";
import { useUI } from "@/lib/client/ui";
import { MusicNoteIcon, PlusIcon } from "../../icons";
import { Button } from "../../kit/button";
import { Sheet, SheetItem } from "../sheet";

export function AddToPlaylistSheet() {
  const { createPlaylist, updatePlaylist } = usePlaylistActions();
  const ids = useUI((s) => s.addToPlaylist);
  const close = useUI((s) => s.closeAddToPlaylist);
  const { data: me } = useMe();
  const [busy, setBusy] = useState(false);
  if (!ids) return <Sheet open={false} onClose={close} label="Add to playlist">{null}</Sheet>;
  const add = async (playlistId: string, name: string) => {
    setBusy(true);
    try {
      await updatePlaylist(playlistId, { add: ids });
      toast(`Added to ${name}`);
      close();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open onClose={close} label="Add to playlist">
      <h2 className="px-5 pb-3 pt-4 text-center text-lg font-semibold">Add to playlist</h2>
      <div className="flex justify-center pb-3">
        <Button
          variant="primary"
          icon={<PlusIcon size={16} />}
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const p = await createPlaylist({ trackIds: ids });
              toast(`Added to ${p.name}`);
              close();
            } finally {
              setBusy(false);
            }
          }}
        >
          New playlist
        </Button>
      </div>
      <div className="max-h-[50dvh] overflow-y-auto pb-2">
        {me?.playlists.map((p) => (
          <SheetItem key={p.id} icon={<MusicNoteIcon />} onClick={() => add(p.id, p.name)}>
            <span className="block">{p.name}</span>
            <span className="block text-xs text-subdued">{p.trackIds.length} songs</span>
          </SheetItem>
        ))}
        {!me?.playlists.length && <p className="px-5 pb-4 text-center text-sm text-subdued">You don&apos;t have any playlists yet.</p>}
      </div>
    </Sheet>
  );
}

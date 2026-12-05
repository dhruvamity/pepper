"use client";

import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/client/auth";
import { sendJamAction } from "@/lib/client/jam";
import { useMe } from "@/lib/client/me";
import { usePlayer } from "@/lib/client/player/store";
import { toast } from "@/lib/client/toast";
import { useUI } from "@/lib/client/ui";
import { ChartIcon, LibraryIcon, LogoutIcon, RadioIcon, UploadIcon, UsersIcon } from "../icons";
import { ProfileCard } from "../kit/widgets/profile-card";
import { Sheet, SheetItem } from "../ui/sheet";
import { ModeControl } from "./mode-switcher";

export function ProfileSheet() {
  const open = useUI((s) => s.profileOpen);
  const setOpen = useUI((s) => s.setProfileOpen);
  const { user, signOut, mode } = useAuth();
  const { data: me } = useMe();
  const autoplay = usePlayer((s) => s.autoplay);
  const router = useRouter();
  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };
  return (
    <Sheet open={open} onClose={() => setOpen(false)} label="Account">
      <div className="p-3">
        <ProfileCard
          name={user?.name ?? "Listener"}
          avatar={user?.photoURL ?? undefined}
          detail={user?.email ?? (mode === "demo" ? "Local demo account" : undefined)}
          badge={me?.user.isAdmin ? <span className="mb-1 mr-1 rounded-full bg-accent/15 px-2.5 py-1 text-[11px] font-semibold text-accent">Admin</span> : undefined}
          id={me?.user.uid}
          onCopy={(ok) => (ok ? toast("Pepper ID copied") : toast("Could not copy Pepper ID", "error"))}
        />
        <div className="mt-3 md:hidden">
          <ModeControl />
        </div>
      </div>
      <div className="pb-2">
        <SheetItem icon={<ChartIcon size={22} />} onClick={() => go("/stats")}>
          Your listening stats
        </SheetItem>
        <SheetItem icon={<LibraryIcon size={22} />} onClick={() => go("/library")}>
          Your Library
        </SheetItem>
        <SheetItem icon={<UsersIcon size={22} />} onClick={() => go("/friends")}>
          Friends & Jams
        </SheetItem>
        {me?.user.isAdmin && (
          <>
            <SheetItem icon={<ChartIcon size={22} />} onClick={() => go("/admin")}>
              Admin dashboard
            </SheetItem>
            <SheetItem icon={<UploadIcon size={22} />} onClick={() => go("/admin/upload")}>
              Upload music
            </SheetItem>
          </>
        )}
        <label className="flex cursor-pointer items-center gap-4 px-5 py-3 text-[15px] font-medium hover:bg-well">
          <span className="flex w-6 justify-center text-subdued">
            <RadioIcon size={22} />
          </span>
          <span className="flex-1">
            Autoplay
            <span className="block text-xs font-normal text-subdued">Keep playing similar songs when your music ends</span>
          </span>
          <input type="checkbox" className="switch" checked={autoplay} onChange={(e) => usePlayer.getState().setAutoplay(e.target.checked)} />
        </label>
        <SheetItem
          icon={<LogoutIcon size={22} />}
          onClick={async () => {
            setOpen(false);
            await sendJamAction({ type: "leave" });
            usePlayer.getState().stop();
            await signOut();
            router.replace("/login");
          }}
        >
          Log out
        </SheetItem>
      </div>
    </Sheet>
  );
}

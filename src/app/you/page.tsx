"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import useSWR from "swr";
import { ChartIcon, ChevronRightIcon, HeartIcon, LibraryIcon, LogoutIcon, MoonIcon, RadioIcon, SettingsIcon, UploadIcon, UsersIcon } from "@/components/icons";
import { Plate } from "@/components/kit/plate";
import { ModeControl } from "@/components/nav/mode-switcher";
import { Avatar, TopBar } from "@/components/nav/top-bar";
import { fetcher } from "@/lib/client/api";
import { useAuth } from "@/lib/client/auth";
import { jamButtonLabel, sendJamAction, setJamOpen, useJam } from "@/lib/client/jam";
import { useMe } from "@/lib/client/me";
import { usePlayer } from "@/lib/client/player/store";
import type { SocialResponse } from "@/lib/client/social";
import { useUI } from "@/lib/client/ui";

function Item({ icon, title, body, badge, href, onClick }: { icon: React.ReactNode; title: string; body?: string; badge?: number; href?: string; onClick?: () => void }) {
  const inner = (
    <>
      <span aria-hidden className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sel text-essential">{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-semibold">{title}</span>
        {body && <span className="block truncate text-xs text-subdued">{body}</span>}
      </span>
      {badge ? <span className="meta rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-on-accent">{badge}</span> : null}
      <ChevronRightIcon size={14} className="shrink-0 text-subdued" />
    </>
  );
  const className = "ow-tap flex w-full items-center gap-4 rounded-control px-3 py-2.5 text-left";
  return href ? (
    <Link href={href} className={className}>{inner}</Link>
  ) : (
    <button type="button" onClick={onClick} className={className}>{inner}</button>
  );
}

/** The "You" tab: account, stats, friends, playback settings and admin tools in one place. */
export default function YouPage() {
  const { user, signOut, mode } = useAuth();
  const { data: me } = useMe();
  const router = useRouter();
  const jam = useJam(jamButtonLabel);
  const sleeping = usePlayer((s) => s.sleepAt !== null || s.sleepAfterTrack);
  const { data: social } = useSWR<SocialResponse>(me ? "/api/connections" : null, fetcher, { refreshInterval: 60_000 });
  const pending = (social?.connections.filter((c) => c.status === "pending" && c.requestedBy !== me?.user.uid).length ?? 0) + (social?.jamRequests.filter((r) => r.toUid === me?.user.uid && r.status === "pending").length ?? 0);
  const likes = Object.keys(me?.library.likes ?? {}).length;
  return (
    <div className="pb-8">
      <TopBar showBack={false}>
        <h1 className="text-2xl font-semibold">You</h1>
      </TopBar>
      <div className="mx-auto max-w-2xl space-y-3 px-2 sm:px-4">
        <Plate hue="var(--color-accent)" glow={0.28} grain>
          <Link href={`/user/${me?.user.uid ?? ""}`} className="ow-tap flex items-center gap-4 rounded-[inherit] p-4">
            <Avatar size={56} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-display text-xl font-semibold tracking-tight">{user?.name}</span>
              <span className="block truncate text-[13px] text-subdued">{user?.email ?? (mode === "demo" ? "Local demo account" : "")}</span>
              <span className="mt-1 block text-xs font-semibold text-accent">View profile</span>
            </span>
            {me?.user.isAdmin && <span className="rounded-full bg-accent/15 px-2.5 py-1 text-[11px] font-semibold text-accent">Admin</span>}
          </Link>
        </Plate>

        <div className="md:hidden">
          <ModeControl />
        </div>

        <Plate className="p-1.5">
          <Item icon={<ChartIcon size={20} />} title="Your stats" body="Minutes, top artists, listening clock" href="/stats" />
          <Item icon={<UsersIcon size={20} />} title="Friends & Jams" body="Invite friends, see what they play" badge={pending} href="/friends" />
          <Item icon={<RadioIcon size={20} />} title={jam} body={jam === "Jam" ? "Listen together in real time" : "Open your Jam"} onClick={() => setJamOpen(true)} />
          <Item icon={<HeartIcon size={20} />} title="Liked Songs" body={`${likes} song${likes === 1 ? "" : "s"}`} href="/liked" />
          <Item icon={sleeping ? <MoonIcon size={20} /> : <SettingsIcon size={20} />} title="Playback settings" body={sleeping ? "Sleep timer on · crossfade, speed, volume" : "Autoplay, crossfade, volume, speed, sleep timer"} onClick={() => useUI.getState().setPlaybackSettingsOpen(true)} />
        </Plate>

        {me?.user.isAdmin && (
          <Plate as="section" className="p-1.5">
            <h2 className="eyebrow px-3 pb-1 pt-2 font-sans">Admin</h2>
            <Item icon={<ChartIcon size={20} />} title="Dashboard" href="/admin" />
            <Item icon={<UploadIcon size={20} />} title="Upload music" href="/admin/upload" />
            <Item icon={<LibraryIcon size={20} />} title="Manage library" href="/admin/library" />
          </Plate>
        )}

        <Plate className="p-1.5">
          <Item
            icon={<LogoutIcon size={20} />}
            title="Log out"
            onClick={async () => {
              await sendJamAction({ type: "leave" });
              usePlayer.getState().stop();
              await signOut();
              router.replace("/login");
            }}
          />
        </Plate>
      </div>
    </div>
  );
}

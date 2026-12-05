"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useMe, usePlaylistActions } from "@/lib/client/me";
import { useAppMode } from "@/lib/client/mode";
import { usePlayer } from "@/lib/client/player/store";
import { ChartIcon, Equalizer, HomeIcon, LibraryIcon, PlusIcon, SearchIcon, UploadIcon, UsersIcon, CompassIcon, SparkleIcon, BookOpenIcon, CloudRainIcon, FireIcon } from "../icons";
import { ModeSwitcher } from "./mode-switcher";

function NavLink({ href, icon, label, active }: { href: string; icon: React.ReactNode; label: string; active: boolean }) {
  return (
    <Link href={href} className={`flex h-10 items-center gap-4 rounded px-2 text-sm font-bold transition-colors ${active ? "text-white" : "text-subdued hover:text-white"}`}>
      {icon}
      {label}
    </Link>
  );
}

export function Sidebar() {
  const { createPlaylist } = usePlaylistActions();
  const path = usePathname();
  const router = useRouter();
  const { data: me } = useMe();
  const { mode } = useAppMode();
  const isSalt = mode === "salt";
  const ctx = usePlayer((s) => s.context);
  const playing = usePlayer((s) => s.playing);
  const isAdmin = me?.user.isAdmin;
  return (
    <aside className="hidden w-[248px] shrink-0 flex-col bg-black pt-6 md:flex lg:w-[280px]">
      <ModeSwitcher />
      <nav className="px-4" aria-label="Main">
        <NavLink href="/" label="Home" active={path === "/"} icon={<HomeIcon filled={path === "/"} />} />
        <NavLink href="/search" label="Search" active={path.startsWith("/search")} icon={<SearchIcon bold={path.startsWith("/search")} />} />
        <NavLink href="/library" label="Your Library" active={path.startsWith("/library")} icon={<LibraryIcon filled={path.startsWith("/library")} />} />
        <NavLink href="/friends" label="Friends & Jams" active={path.startsWith("/friends")} icon={<UsersIcon size={20} />} />
      </nav>

      {isSalt ? (
        /* Salt Focus Mixes & Soundscapes */
        <div className="mt-6 px-4 flex-1 overflow-y-auto scroll-area">
          <div className="px-2 pb-2 text-[11px] font-bold uppercase tracking-widest text-[#4F9DFF]">
            Focus Soundscapes
          </div>
          <div className="flex flex-col gap-1">
            <Link
              href="/mix/salt-daily"
              className={`flex h-8 items-center gap-3 rounded px-2 text-sm transition-colors ${path === "/mix/salt-daily" ? "text-white bg-white/5" : "text-subdued hover:text-white"}`}
            >
              <CompassIcon size={16} className="text-[#4F9DFF]" />
              <span className="truncate">Daily Focus Journey</span>
            </Link>
            <Link
              href="/mix/salt-deep-work"
              className={`flex h-8 items-center gap-3 rounded px-2 text-sm transition-colors ${path === "/mix/salt-deep-work" ? "text-white bg-white/5" : "text-subdued hover:text-white"}`}
            >
              <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#173060] text-[9px] font-bold text-[#70b0ff]">D</span>
              <span className="truncate">Deep Work Flow</span>
            </Link>
            <Link
              href="/mix/salt-creative"
              className={`flex h-8 items-center gap-3 rounded px-2 text-sm transition-colors ${path === "/mix/salt-creative" ? "text-white bg-white/5" : "text-subdued hover:text-white"}`}
            >
              <SparkleIcon size={16} className="text-[#b76eff]" />
              <span className="truncate">Creative Spark & Lo-Fi</span>
            </Link>
            <Link
              href="/mix/salt-learning"
              className={`flex h-8 items-center gap-3 rounded px-2 text-sm transition-colors ${path === "/mix/salt-learning" ? "text-white bg-white/5" : "text-subdued hover:text-white"}`}
            >
              <BookOpenIcon size={16} className="text-[#38e1a6]" />
              <span className="truncate">Study & Encoding</span>
            </Link>
            <Link
              href="/mix/salt-rain"
              className={`flex h-8 items-center gap-3 rounded px-2 text-sm transition-colors ${path === "/mix/salt-rain" ? "text-white bg-white/5" : "text-subdued hover:text-white"}`}
            >
              <CloudRainIcon size={16} className="text-[#56a7f5]" />
              <span className="truncate">Rain, Thunder & Drift</span>
            </Link>
            <Link
              href="/mix/salt-momentum"
              className={`flex h-8 items-center gap-3 rounded px-2 text-sm transition-colors ${path === "/mix/salt-momentum" ? "text-white bg-white/5" : "text-subdued hover:text-white"}`}
            >
              <FireIcon size={16} className="text-[#ff9142]" />
              <span className="truncate">Momentum & Drive</span>
            </Link>
          </div>
        </div>
      ) : (
        /* Pepper standard playlists & actions */
        <>
          <div className="mt-6 px-4">
            <button
              type="button"
              onClick={async () => {
                const p = await createPlaylist();
                router.push(`/playlist/${p.id}`);
              }}
              className="group flex h-10 w-full items-center gap-4 rounded px-2 text-sm font-bold text-subdued transition-colors hover:text-white"
            >
              <span className="flex h-6 w-6 items-center justify-center rounded-[2px] bg-subdued text-black transition-colors group-hover:bg-white">
                <PlusIcon size={12} />
              </span>
              Create Playlist
            </button>
            <Link href="/liked" className={`group flex h-10 items-center gap-4 rounded px-2 text-sm font-bold transition-colors ${path === "/liked" ? "text-white" : "text-subdued hover:text-white"}`}>
              <span className="flex h-6 w-6 items-center justify-center rounded-[2px] bg-gradient-to-br from-[#450af5] to-[#c4efd9] opacity-80 group-hover:opacity-100">
                <svg viewBox="0 0 24 24" className="h-3 w-3 fill-white" aria-hidden="true">
                  <path d="M15.724 4.22A4.313 4.313 0 0 0 12.192.814a4.269 4.269 0 0 0-3.622 1.13.837.837 0 0 1-1.14 0 4.272 4.272 0 0 0-6.21 5.855l5.916 7.05a1.128 1.128 0 0 0 1.727 0l5.916-7.05a4.228 4.228 0 0 0 .945-3.58z" transform="translate(4 4)" />
                </svg>
              </span>
              Liked Songs
            </Link>
            <Link href="/stats" className={`flex h-10 items-center gap-4 rounded px-2 text-sm font-bold transition-colors ${path === "/stats" ? "text-white" : "text-subdued hover:text-white"}`}>
              <span className="flex h-6 w-6 items-center justify-center rounded-[2px] bg-[#056952]">
                <ChartIcon size={14} className="text-[#1ed760]" />
              </span>
              Your stats
            </Link>
          </div>
          <div className="mx-6 mt-3 border-t border-[#282828]" />
          <div className="scroll-area mt-2 flex-1 overflow-y-auto px-4 pb-4">
            {me?.playlists.map((p) => (
              <Link
                key={p.id}
                href={`/playlist/${p.id}`}
                className={`flex h-8 items-center justify-between gap-2 rounded px-2 text-sm transition-colors ${path === `/playlist/${p.id}` ? "text-white" : "text-subdued hover:text-white"}`}
              >
                <span className="truncate">{p.name}</span>
                {ctx?.type === "playlist" && ctx.id === p.id && <Equalizer playing={playing} />}
              </Link>
            ))}
          </div>
        </>
      )}

      {isAdmin && (
        <div className="border-t border-[#282828] px-4 py-3">
          <div className="px-2 pb-1 text-[11px] font-bold uppercase tracking-widest text-subdued">Admin</div>
          <NavLink href="/admin" label="Dashboard" active={path === "/admin"} icon={<ChartIcon size={20} />} />
          <NavLink href="/admin/upload" label="Upload music" active={path === "/admin/upload"} icon={<UploadIcon size={20} />} />
          <NavLink href="/admin/library" label="Manage library" active={path === "/admin/library"} icon={<LibraryIcon size={20} />} />
        </div>
      )}
    </aside>
  );
}

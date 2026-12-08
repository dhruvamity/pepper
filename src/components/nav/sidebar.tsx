"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCatalog } from "@/lib/client/catalog";
import { useMe, usePlaylistActions } from "@/lib/client/me";
import { useAppMode } from "@/lib/client/mode";
import { usePlayer } from "@/lib/client/player/store";
import { ChartIcon, ChevronDownIcon, Equalizer, HomeIcon, LibraryIcon, PlusIcon, SearchIcon, UploadIcon, UsersIcon } from "../icons";
import { cx } from "../kit/cx";
import { Label } from "../kit/label";
import { Collage } from "../ui/cover";
import { LikedTile } from "../ui/liked-tile";
import { ModeSwitcher } from "./mode-switcher";
import { SALT_MIXES } from "./salt-mixes";

const row = (active: boolean) =>
  cx("ow-tap flex h-10 w-full items-center gap-3 rounded-control px-2 text-sm font-semibold transition-colors", active ? "bg-sel text-essential" : "text-subdued hover:text-essential");

function NavLink({ href, icon, label, active, trailing }: { href: string; icon: React.ReactNode; label: string; active: boolean; trailing?: React.ReactNode }) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined} className={row(active)}>
      <span className="grid w-8 shrink-0 place-items-center">{icon}</span>
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {trailing}
    </Link>
  );
}

export function Sidebar() {
  const { createPlaylist } = usePlaylistActions();
  const path = usePathname();
  const router = useRouter();
  const { data: me } = useMe();
  const { catalog } = useCatalog();
  const salt = useAppMode((s) => s.mode === "salt");
  const ctx = usePlayer((s) => s.context);
  const playing = usePlayer((s) => s.playing);
  return (
    <aside className="hidden w-[248px] shrink-0 flex-col pb-[var(--player-bar-h)] pt-6 md:flex lg:w-[272px]">
      <ModeSwitcher />
      <nav className="flex flex-col gap-0.5 px-4" aria-label="Main">
        <NavLink href="/" label="Home" active={path === "/"} icon={<HomeIcon size={22} filled={path === "/"} />} />
        <NavLink href="/search" label="Search" active={path.startsWith("/search")} icon={<SearchIcon size={22} bold={path.startsWith("/search")} />} />
        <NavLink href="/library" label="Your Library" active={path.startsWith("/library")} icon={<LibraryIcon size={22} filled={path.startsWith("/library")} />} />
        <NavLink href="/friends" label="Friends & Jams" active={path.startsWith("/friends")} icon={<UsersIcon size={22} filled={path.startsWith("/friends")} />} />
      </nav>

      <div className="mx-6 mt-4 border-t border-line" />
      <div className="scroll-area mt-3 flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-4 pb-3">
        {salt ? (
          <>
            <Label className="px-2 pb-1">Focus soundscapes</Label>
            {SALT_MIXES.map(({ id, label, icon: Icon, tone }) => (
              <NavLink key={id} href={`/mix/${id}`} label={label} active={path === `/mix/${id}`} icon={<Icon size={18} className={tone} />} />
            ))}
          </>
        ) : (
          <>
            <NavLink
              href="/liked"
              label="Liked Songs"
              active={path === "/liked"}
              icon={<LikedTile className="h-8 w-8 rounded-cover" />}
              trailing={ctx?.type === "liked" ? <Equalizer playing={playing} /> : undefined}
            />
            <NavLink href="/stats" label="Your stats" active={path === "/stats"} icon={<ChartIcon size={20} filled={path === "/stats"} />} />
            <button
              type="button"
              onClick={async () => {
                const p = await createPlaylist();
                router.push(`/playlist/${p.id}`);
              }}
              className={row(false)}
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-cover bg-well shadow-[inset_0_0_0_1px_var(--color-hair)]">
                <PlusIcon size={14} />
              </span>
              Create Playlist
            </button>
            {me?.playlists.map((p) => (
              <NavLink
                key={p.id}
                href={`/playlist/${p.id}`}
                label={p.name}
                active={path === `/playlist/${p.id}`}
                icon={<Collage images={p.trackIds.map((id) => catalog?.byId.get(id)?.cover).filter(Boolean).slice(0, 4)} className="h-8 w-8" rounded="rounded-cover" />}
                trailing={ctx?.type === "playlist" && ctx.id === p.id ? <Equalizer playing={playing} /> : undefined}
              />
            ))}
          </>
        )}
      </div>

      {me?.user.isAdmin && (
        <details key={path.startsWith("/admin") ? "admin" : "other"} open={path.startsWith("/admin") || undefined} className="group border-t border-line px-4 py-2">
          <summary className="ow-tap flex h-9 cursor-pointer list-none items-center gap-2 rounded-control px-2 [&::-webkit-details-marker]:hidden">
            <span className="eyebrow flex-1">Admin</span>
            <ChevronDownIcon size={12} className="text-subdued transition-transform group-open:rotate-180" />
          </summary>
          <div className="flex flex-col gap-0.5 pt-1">
            <NavLink href="/admin" label="Dashboard" active={path === "/admin"} icon={<ChartIcon size={20} />} />
            <NavLink href="/admin/upload" label="Upload music" active={path === "/admin/upload"} icon={<UploadIcon size={20} />} />
            <NavLink href="/admin/library" label="Manage library" active={path === "/admin/library"} icon={<LibraryIcon size={20} />} />
          </div>
        </details>
      )}
    </aside>
  );
}

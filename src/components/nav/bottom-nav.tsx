"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useMe } from "@/lib/client/me";
import { HomeIcon, LibraryIcon, SearchIcon } from "../icons";
import { cx } from "../kit/cx";
import { Avatar } from "./top-bar";

const tab = "flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium";
const pill = (active: boolean) => cx("grid h-7 w-14 place-items-center rounded-full transition-colors", active && "bg-sel");

function Tab({ href, label, active, icon }: { href: string; label: string; active: boolean; icon: React.ReactNode }) {
  return (
    <Link href={href} className={cx(tab, active ? "text-essential" : "text-subdued")} aria-current={active ? "page" : undefined}>
      <span className={pill(active)}>{icon}</span>
      {label}
    </Link>
  );
}

/** Phone tab bar: Home, Search, Library and You. Stats, friends, settings and admin live under You. */
export function BottomNav() {
  const path = usePathname();
  const { data: me } = useMe();
  const library = path.startsWith("/library") || path === "/liked";
  const you = path === "/you" || path === "/stats" || path.startsWith("/friends") || path.startsWith("/admin") || path.startsWith("/add/") || (!!me && path === `/user/${me.user.uid}`);
  return (
    <nav
      aria-label="Main"
      className="flex h-[calc(var(--bottom-nav-h)+env(safe-area-inset-bottom))] items-stretch border-t border-line bg-chrome/92 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
    >
      <Tab href="/" label="Home" active={path === "/"} icon={<HomeIcon size={22} filled={path === "/"} />} />
      <Tab href="/search" label="Search" active={path.startsWith("/search")} icon={<SearchIcon size={22} bold={path.startsWith("/search")} />} />
      <Tab href="/library" label="Library" active={library} icon={<LibraryIcon size={22} filled={library} />} />
      <Tab href="/you" label="You" active={you} icon={<span aria-hidden className={cx("rounded-full", you && "ring-2 ring-accent")}><Avatar size={22} /></span>} />
    </nav>
  );
}

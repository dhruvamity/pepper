"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { jamButtonLabel, setJamOpen, useJam } from "@/lib/client/jam";
import { HomeIcon, LibraryIcon, SearchIcon, UsersIcon } from "../icons";
import { cx } from "../kit/cx";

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

/** Phone tab bar: Home, Search, Library and Jam. Stats and Admin live in the account sheet. */
export function BottomNav() {
  const path = usePathname();
  const jam = useJam(jamButtonLabel);
  const library = path.startsWith("/library") || path === "/liked" || path === "/stats";
  return (
    <nav
      aria-label="Main"
      className="flex h-[calc(var(--bottom-nav-h)+env(safe-area-inset-bottom))] items-stretch border-t border-line bg-chrome/92 px-2 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
    >
      <Tab href="/" label="Home" active={path === "/"} icon={<HomeIcon size={22} filled={path === "/"} />} />
      <Tab href="/search" label="Search" active={path.startsWith("/search")} icon={<SearchIcon size={22} bold={path.startsWith("/search")} />} />
      <Tab href="/library" label="Library" active={library} icon={<LibraryIcon size={22} filled={library} />} />
      <button type="button" onClick={() => setJamOpen(true)} className={cx(tab, jam !== "Jam" ? "text-accent" : "text-subdued")}>
        <span className={pill(jam !== "Jam")}>
          <UsersIcon size={22} filled={jam !== "Jam"} />
        </span>
        <span className="max-w-full truncate">{jam}</span>
      </button>
    </nav>
  );
}

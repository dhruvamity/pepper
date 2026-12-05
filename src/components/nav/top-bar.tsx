"use client";

import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/client/auth";
import { useUI } from "@/lib/client/ui";
import { ChevronLeftIcon, ChevronRightIcon } from "../icons";
import { PersonAvatar } from "../kit/avatar";
import { mix } from "../kit/color";
import { PlayButton } from "../ui/play-button";
import { useScrollProgress } from "./scroll";

export function Avatar({ size = 32, className = "" }: { size?: number; className?: string }) {
  const { user } = useAuth();
  return <PersonAvatar name={user?.name ?? "?"} src={user?.photoURL ?? undefined} size={size} className={className} />;
}

/**
 * Sticky page header. Clear over a page's hero; once scrolled it blurs the page behind it,
 * draws a hairline and reveals the page title (and a compact play button).
 */
export function TopBar({
  title,
  color,
  onPlay,
  playing,
  showBack = true,
  children,
  fadeStart = 180,
  fadeEnd = 280,
}: {
  title?: string;
  /** Tints the blurred bar with the page's hue. */
  color?: string;
  onPlay?: () => void;
  playing?: boolean;
  showBack?: boolean;
  children?: React.ReactNode;
  fadeStart?: number;
  fadeEnd?: number;
}) {
  const router = useRouter();
  const p = useScrollProgress(fadeStart, fadeEnd);
  const { user } = useAuth();
  const openProfile = useUI((s) => s.setProfileOpen);
  const nav = "ow-tap h-8 w-8 items-center justify-center rounded-full bg-chrome/60 text-essential shadow-rim";
  return (
    <div className="sticky top-0 z-30 safe-top">
      <div
        aria-hidden
        className="absolute inset-0 border-b border-line backdrop-blur-xl"
        style={{ opacity: p, backgroundColor: color ? mix(mix(color, 38, "var(--color-surface)"), 82) : mix("var(--color-surface)", 78) }}
      />
      <div className="relative flex h-14 items-center gap-2 px-4 sm:h-16 sm:px-6">
        {showBack && (
          <>
            <button type="button" aria-label="Go back" onClick={() => router.back()} className={`flex ${nav}`}>
              <ChevronLeftIcon size={16} />
            </button>
            <button type="button" aria-label="Go forward" onClick={() => router.forward()} className={`hidden md:flex ${nav}`}>
              <ChevronRightIcon size={16} />
            </button>
          </>
        )}
        <div className="flex min-w-0 flex-1 items-center gap-3 transition-opacity" style={{ opacity: title ? p : 1 }}>
          {onPlay && title && p > 0.5 && <PlayButton size={40} playing={playing} onClick={onPlay} />}
          {title ? <span className="truncate font-display text-xl font-semibold sm:text-2xl">{title}</span> : children}
        </div>
        <button
          type="button"
          onClick={() => openProfile(true)}
          className="ow-tap hidden items-center gap-2 rounded-full bg-chrome/60 p-0.5 pr-3 text-sm font-semibold shadow-rim md:flex"
          aria-label="Account"
        >
          <Avatar size={28} />
          <span aria-hidden className="max-w-[140px] truncate">{user?.name}</span>
        </button>
      </div>
    </div>
  );
}

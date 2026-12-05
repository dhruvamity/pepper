"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError } from "@/lib/client/api";
import { useAuth } from "@/lib/client/auth";
import { useCatalog } from "@/lib/client/catalog";
import { useMe } from "@/lib/client/me";
import { Logo } from "./icons";
import { Button } from "./kit/button";
import { Plate } from "./kit/plate";
import { BottomNav } from "./nav/bottom-nav";
import { Notifications } from "./nav/notifications";
import { ProfileSheet } from "./nav/profile-sheet";
import { ScrollCtx } from "./nav/scroll";
import { Sidebar } from "./nav/sidebar";
import { AlexaPlaybackProvider } from "./player/alexa-playback";
import { PlayerEngine } from "./player/engine";
import { ListeningActivityPublisher } from "./player/listening-activity";
import { JamPanel } from "./player/jam-panel";
import { MiniPlayer } from "./player/mini-player";
import { NowPlaying } from "./player/now-playing";
import { PlayerBar } from "./player/player-bar";
import { QueuePanel } from "./player/queue-panel";
import { QuickSearch } from "./search/quick-search";
import { AddToPlaylistSheet } from "./ui/sheets/add-to-playlist";
import { CreditsSheet } from "./ui/sheets/credits";
import { TrackMenuSheet } from "./ui/sheets/track-menu";
import { Toaster } from "./ui/toaster";

const PUBLIC = ["/login"];
const BARE = ["/login", "/onboarding"];

function Splash() {
  return (
    <div className="flex h-dvh items-center justify-center bg-chrome">
      <Logo className="animate-pulse text-3xl" />
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { status } = useAuth();
  const path = usePathname();
  const router = useRouter();
  const isPublic = PUBLIC.includes(path);
  const bare = BARE.includes(path);

  useEffect(() => {
    if (status === "signedOut" && !isPublic) router.replace(`/login${path !== "/" ? `?next=${encodeURIComponent(path)}` : ""}`);
    if (status === "signedIn" && path === "/login") {
      const next = new URLSearchParams(location.search).get("next");
      router.replace(next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\") ? next : "/");
    }
  }, [status, isPublic, path, router]);

  if (status === "loading") return <Splash />;
  if (status === "signedOut") return isPublic ? <>{children}</> : <Splash />;
  if (path === "/login") return <Splash />;
  return (
    <SignedIn bare={bare} path={path}>
      {children}
    </SignedIn>
  );
}

/** Shown when Pepper is invite-only and this account isn't on the guest list. */
function NotInvited({ message }: { message: string }) {
  const { signOut } = useAuth();
  return (
    <main className="grid h-dvh place-items-center bg-chrome px-4">
      <Plate hue="var(--color-accent)" glow={0.2} grain float className="flex w-full max-w-md flex-col items-center gap-5 rounded-sheet px-6 py-10 text-center">
        <Logo className="text-3xl" />
        <h1 className="text-2xl font-semibold text-balance">You&apos;re not on the guest list yet</h1>
        <p className="max-w-sm text-subdued">{message}</p>
        <Button variant="primary" size="lg" onClick={() => void signOut()}>
          Use another account
        </Button>
      </Plate>
    </main>
  );
}

function SignedIn({ children, bare, path }: { children: React.ReactNode; bare: boolean; path: string }) {
  const { data: me, error: meError } = useMe();
  const { catalog } = useCatalog();
  const router = useRouter();
  const [main, setMain] = useState<HTMLElement | null>(null);

  // First visit: ask for favourite artists so recommendations are good from day one.
  useEffect(() => {
    if (!me || !catalog || me.user.onboarded || path === "/onboarding" || path.startsWith("/admin") || path.startsWith("/jam/")) return;
    if (catalog.artists.size >= 3 && !sessionStorage.getItem("pepper.skipOnboarding")) router.replace("/onboarding");
  }, [me, catalog, path, router]);

  // Scroll to top on navigation (the main element is the scroll container).
  useEffect(() => {
    main?.scrollTo({ top: 0 });
  }, [path, main]);

  if (meError instanceof ApiError && (meError.data as { code?: string } | undefined)?.code === "not_invited") {
    return <NotInvited message={meError.message} />;
  }
  if (bare) {
    return (
      <>
        {children}
        <Toaster />
      </>
    );
  }
  return (
    <AlexaPlaybackProvider>
      <div className="relative flex h-dvh flex-col bg-chrome">
        <div className="flex min-h-0 flex-1">
          <Sidebar />
          <main ref={setMain} id="main" className="scroll-area relative min-w-0 flex-1 overflow-y-auto overflow-x-hidden bg-surface md:mr-2 md:mt-2 md:rounded-card md:shadow-rim">
            <ScrollCtx.Provider value={main}>{children}</ScrollCtx.Provider>
            <div className="h-[calc(var(--mini-player-h)+var(--bottom-nav-h)+env(safe-area-inset-bottom)+20px)] md:h-[calc(var(--player-bar-h)+16px)]" aria-hidden="true" />
          </main>
        </div>
        <PlayerBar />
        <div className="fixed inset-x-0 bottom-0 z-40 md:hidden">
          <MiniPlayer />
          <BottomNav />
        </div>
        <NowPlaying />
        <QueuePanel />
        <QuickSearch />
        <TrackMenuSheet />
        <AddToPlaylistSheet />
        <CreditsSheet />
        <ProfileSheet />
        <Notifications />
        <Toaster />
        <PlayerEngine />
        <ListeningActivityPublisher />
        <JamPanel />
      </div>
    </AlexaPlaybackProvider>
  );
}

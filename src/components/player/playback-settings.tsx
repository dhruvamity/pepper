"use client";

import { useCallback, useSyncExternalStore } from "react";
import { canSetVolume } from "@/lib/client/player/media-session";
import { usePlayer } from "@/lib/client/player/store";
import { useUI } from "@/lib/client/ui";
import { useAppMode } from "@/lib/client/mode";
import { Button } from "../kit/button";
import { Segmented } from "../kit/segmented";
import { ShrinkTimer } from "../kit/widgets/shrink-timer";
import { Sheet } from "../ui/sheet";

const noChange = () => () => {};
const SPEEDS = [0.75, 1, 1.25, 1.5, 2].map((rate) => ({ value: String(rate), label: `${rate}×` }));
const SLEEP = [5, 15, 25, 30, 45, 60] as const;

function SwitchRow({ title, body, checked, onChange }: { title: string; body: string; checked: boolean; onChange: (on: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center gap-4 px-5 py-3">
      <span className="min-w-0 flex-1">
        <span className="block text-[15px] font-medium">{title}</span>
        <span className="block text-xs text-subdued">{body}</span>
      </span>
      <input type="checkbox" className="switch" aria-label={title} checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}

/** Live countdown for the sleep timer in whole seconds (null when off). */
export function useSleepRemaining() {
  const sleepAt = usePlayer((s) => s.sleepAt);
  const subscribe = useCallback((onChange: () => void) => {
    if (sleepAt === null) return () => {};
    const timer = setInterval(onChange, 1000);
    return () => clearInterval(timer);
  }, [sleepAt]);
  const snapshot = useCallback(() => (sleepAt === null ? null : Math.max(0, Math.ceil((sleepAt - Date.now()) / 1000))), [sleepAt]);
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

/** Autoplay, crossfade, loudness normalisation, playback speed and the sleep timer. */
export function PlaybackSettingsSheet() {
  const open = useUI((s) => s.playbackSettingsOpen);
  const setOpen = useUI((s) => s.setPlaybackSettingsOpen);
  const autoplay = usePlayer((s) => s.autoplay);
  const crossfade = usePlayer((s) => s.crossfade);
  const normalize = usePlayer((s) => s.normalize);
  const speed = usePlayer((s) => s.speed);
  const sleepAfterTrack = usePlayer((s) => s.sleepAfterTrack);
  const sleepAt = usePlayer((s) => s.sleepAt);
  const sleepMinutes = usePlayer((s) => s.sleepMinutes);
  const sleepFinished = usePlayer((s) => s.sleepFinished);
  const salt = useAppMode((s) => s.mode === "salt");
  const remaining = useSleepRemaining();
  const blends = useSyncExternalStore(noChange, canSetVolume, () => true);
  const st = usePlayer.getState;
  return (
    <Sheet open={open} onClose={() => setOpen(false)} label="Playback settings">
      <h2 className="px-5 pb-1 pt-4 text-xl font-semibold">Playback</h2>
      <div className="py-2">
        <SwitchRow title="Autoplay" body="Keep playing similar songs when your music ends" checked={autoplay} onChange={(on) => st().setAutoplay(on)} />
        <div className="px-5 py-3">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-[15px] font-medium">Crossfade</span>
            <span className="meta text-xs text-subdued">{crossfade} s</span>
          </div>
          <div className="text-xs text-subdued">{!blends ? "Not available here: this device doesn't let websites set the volume" : crossfade ? `${crossfade} s overlap between songs` : "Off: songs hand over without a gap"}</div>
          <input type="range" aria-label="Crossfade seconds" min={0} max={12} step={1} disabled={!blends} value={crossfade} onChange={(e) => st().setCrossfade(e.target.valueAsNumber)} className="range always-thumb mt-2" style={{ "--pct": `${(crossfade / 12) * 100}%` } as React.CSSProperties} />
        </div>
        <SwitchRow title="Normalise volume" body="Even out loud and quiet songs (uses each song's analysed loudness)" checked={normalize} onChange={(on) => st().setNormalize(on)} />
        <div className="px-5 py-3">
          <div className="text-[15px] font-medium">Speed</div>
          <div className="text-xs text-subdued">Pitch stays the same</div>
          <Segmented size="sm" fill label="Playback speed" options={SPEEDS} value={String(speed)} onChange={(rate) => st().setSpeed(Number(rate))} className="mt-2" />
        </div>
        <div className="px-3 py-3">
          <ShrinkTimer
            title={salt ? "Focus timer" : "Sleep timer"}
            options={SLEEP}
            defaultMinutes={salt ? 25 : 30}
            running={sleepAt !== null && remaining !== null && sleepMinutes !== null ? { remaining, totalMinutes: sleepMinutes, endsAt: sleepAt } : null}
            finished={sleepFinished}
            onStart={(minutes) => st().setSleep(minutes)}
            onCancel={() => st().setSleep(null)}
          />
          <div className="mt-2 flex items-center justify-between gap-3 px-2">
            <span className="text-xs text-subdued" aria-live="polite">{sleepAfterTrack ? "Pausing when this song ends" : "Or stop after the current song"}</span>
            <Button size="sm" variant={sleepAfterTrack ? "primary" : "neutral"} aria-pressed={sleepAfterTrack} onClick={() => st().setSleep(sleepAfterTrack ? null : "track")}>
              End of song
            </Button>
          </div>
        </div>
      </div>
    </Sheet>
  );
}

const SHORTCUTS: [string, string][] = [
  ["Space", "Play / pause"],
  ["⌘ / Ctrl + →", "Next song"],
  ["⌘ / Ctrl + ←", "Previous song"],
  ["Shift + →", "Seek forward 10 s"],
  ["Shift + ←", "Seek back 10 s"],
  ["M", "Mute / unmute"],
  ["Esc", "Close the player or a sheet"],
  ["⌘ / Ctrl + K", "Quick search"],
  ["?", "Show this list"],
];

export function ShortcutsSheet() {
  const open = useUI((s) => s.shortcutsOpen);
  const setOpen = useUI((s) => s.setShortcutsOpen);
  return (
    <Sheet open={open} onClose={() => setOpen(false)} label="Keyboard shortcuts">
      <h2 className="px-5 pb-2 pt-4 text-xl font-semibold">Keyboard shortcuts</h2>
      <dl className="px-5 pb-4">
        {SHORTCUTS.map(([keys, what]) => (
          <div key={keys} className="flex items-center justify-between gap-4 border-b border-line py-2.5 text-sm last:border-0">
            <dt className="text-subdued">{what}</dt>
            <dd><kbd className="meta rounded-cover bg-well px-2 py-1 text-xs shadow-[inset_0_0_0_1px_var(--color-hair)]">{keys}</kbd></dd>
          </div>
        ))}
      </dl>
    </Sheet>
  );
}

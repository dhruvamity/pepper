"use client";

import { NEUTRAL, readTune, type Tune } from "../recs/tune";
import type { PlayContext } from "./player/store";
import { useLocalSetting } from "./settings";

const PREFIX = "pepper.tune.";

/** Which saved tuning belongs to a playback context. A song and its radio share one. */
export function tuneKey(context?: PlayContext | null): string | null {
  if (!context?.id) return null;
  return `${context.type === "track" ? "radio" : context.type}:${context.id}`;
}

const parse = (raw: string): Tune => {
  try {
    const saved = JSON.parse(raw) as Partial<Tune>;
    return readTune((key) => String(saved[key as keyof Tune] ?? "")) ?? NEUTRAL;
  } catch {
    return NEUTRAL;
  }
};

export function savedTune(key: string | null): Tune | undefined {
  if (!key) return undefined;
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? parse(raw) : undefined;
  } catch {
    return undefined;
  }
}

export function useTune(key: string): [Tune, (tune: Tune) => void] {
  const [raw, setRaw] = useLocalSetting<string>(PREFIX + key, "{}");
  return [parse(raw), (tune) => setRaw(JSON.stringify(tune))];
}

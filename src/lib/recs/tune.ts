/** "Tune this mix": how far a listener leans a session toward energy, tempo and familiar songs. */
import type { CatalogTrack } from "../types";

/** Each from 0 to 100; 50 leaves the recommender alone. */
export interface Tune {
  energy: number;
  tempo: number;
  familiarity: number;
}

export const NEUTRAL: Tune = { energy: 50, tempo: 50, familiarity: 50 };
export const TUNE_KEYS = ["energy", "tempo", "familiarity"] as const;

export const isTuned = (tune?: Tune | null): tune is Tune => Boolean(tune && TUNE_KEYS.some((key) => tune[key] !== 50));

/** The tempo the slider points at: 70 BPM at the bottom, 170 at the top. */
export const targetBpm = (slider: number) => 70 + slider;

const clamp = (v: number) => Math.max(0, Math.min(100, Math.round(v)));

export function readTune(get: (key: string) => string | null | undefined): Tune | undefined {
  const tune = { ...NEUTRAL };
  for (const key of TUNE_KEYS) {
    const raw = get(key);
    if (raw != null && raw !== "" && Number.isFinite(Number(raw))) tune[key] = clamp(Number(raw));
  }
  return isTuned(tune) ? tune : undefined;
}

export function tuneParams(tune?: Tune | null): Record<string, string> {
  if (!isTuned(tune)) return {};
  return Object.fromEntries(TUNE_KEYS.filter((key) => tune[key] !== 50).map((key) => [key, String(tune[key])]));
}

/** How far a slider sits from the middle, 0 to 1. */
const pull = (slider: number) => Math.abs(slider - 50) / 50;
/** 1 on target, falling to 0 at `span` away; songs without a measurement sit in between. */
const closeness = (value: number | null | undefined, target: number, span: number) => (value == null ? 0.6 : Math.max(0, 1 - Math.abs(value - target) / span) ** 2);

/** A multiplier on a candidate's score: 1 when the sliders are neutral or the song fits them. */
export function tuneFactor(track: Pick<CatalogTrack, "features">, known: boolean, tune?: Tune | null): number {
  if (!isTuned(tune)) return 1;
  const energy = 1 - pull(tune.energy) * 0.85 * (1 - closeness(track.features?.energy, tune.energy / 100, 1));
  const tempo = 1 - pull(tune.tempo) * 0.85 * (1 - closeness(track.features?.bpm, targetBpm(tune.tempo), 80));
  const familiar = known === tune.familiarity > 50 ? 1 : 1 - pull(tune.familiarity) * 0.8;
  return energy * tempo * familiar;
}

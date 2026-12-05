import type { AudioFeatures } from "@/lib/types";
import { Meter } from "../kit/meter";

export function AudioFeatureBars({ f }: { f: AudioFeatures }) {
  const score = (label: string, value: number) => <Meter label={label} value={Math.round(value * 100)} share={value} />;
  return (
    <div className="grid grid-cols-2 gap-x-6 gap-y-4">
      <Meter label="Tempo" value={f.bpm ? `${f.bpm} BPM` : "—"} />
      <Meter label="Loudness" value={`${f.loudness.toFixed(1)} dB`} />
      {score("Energy", f.energy)}
      {score("Danceability", f.danceability)}
      {score("Brightness", f.brightness)}
      {score("Rhythm", f.rhythm)}
    </div>
  );
}

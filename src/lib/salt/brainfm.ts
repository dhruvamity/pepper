import type { CatalogSnapshot, CatalogTrack, HomeSection, MixSummary, Track } from "@/lib/types";
import { dayKey, seededRandom, shuffleInPlace } from "@/lib/util";
import catalogData from "./brainfm-catalog.json";

export interface BrainFmCategory {
  id: string;
  name: string;
  description: string;
  color: string;
  accent: string;
}

export const BRAIN_FM_CATEGORIES: BrainFmCategory[] = [
  {
    id: "deep-work",
    name: "Deep Work",
    description: "High-neural-engagement soundscapes for sustained distraction-free flow",
    color: "#0c1f4a",
    accent: "#4F9DFF",
  },
  {
    id: "creativity",
    name: "Creative Flow",
    description: "Acoustic stimulation designed to widen attention and enhance divergent thinking",
    color: "#301354",
    accent: "#b76eff",
  },
  {
    id: "learning",
    name: "Study & Learning",
    description: "Calibrated rhythmic patterns for reading, research, and deep memory retention",
    color: "#0a3a30",
    accent: "#38e1a6",
  },
  {
    id: "motivation",
    name: "Momentum & Drive",
    description: "Upbeat rhythmic drive to overcome inertia and crush high-effort tasks",
    color: "#4a240c",
    accent: "#ff9142",
  },
];

const CATEGORY_COLORS: Record<string, string> = {
  "deep-work": "#0c1f4a",
  "creativity": "#301354",
  "learning": "#0a3a30",
  "motivation": "#4a240c",
};

export interface BrainFmRawTrack {
  id: string;
  title: string;
  rawTitle: string;
  artists: { id: string; name: string }[];
  album: { id: string; title: string };
  category: string;
  genres: string[];
  durationMs: number;
  audio: {
    provider: string;
    key: string;
    size: number;
    contentType: string;
    sha256: string;
    originalName: string;
    bitrate?: number;
    sampleRate?: number;
  };
  createdAt: number;
  updatedAt?: number;
  uploadedBy?: string;
}

export interface BrainFmTrack extends Track {
  category: string;
}

const rawTracks = (catalogData as unknown as { tracks: BrainFmRawTrack[] }).tracks;
const allTracks: BrainFmTrack[] = rawTracks.map((t) => {
  const cat = t.category ?? "deep-work";
  return {
    id: t.id,
    title: t.title,
    rawTitle: t.rawTitle,
    artists: t.artists,
    album: t.album,
    category: cat,
    genres: t.genres,
    durationMs: t.durationMs,
    hasLyrics: false,
    audio: t.audio,
    cover: {
      sm: "",
      lg: "",
      color: CATEGORY_COLORS[cat] ?? "#0c1f4a",
    },
    createdAt: t.createdAt,
    updatedAt: t.updatedAt ?? t.createdAt,
    uploadedBy: t.uploadedBy ?? "system-import",
  };
});

const tracksById = new Map<string, BrainFmTrack>(allTracks.map((t) => [t.id, t]));

export function getBrainFmTrack(id: string): BrainFmTrack | undefined {
  return tracksById.get(id);
}

export function isBrainFmTrack(id: string): boolean {
  return tracksById.has(id);
}

export function getAllBrainFmTracks(): BrainFmTrack[] {
  return allTracks;
}

export function getBrainFmCatalogSnapshot(): CatalogSnapshot {
  return {
    version: catalogData.version,
    tracks: allTracks.map(
      (t): CatalogTrack => ({
        id: t.id,
        title: t.title,
        subtitle: t.subtitle,
        artists: t.artists,
        album: t.album,
        genres: t.genres,
        year: t.year,
        durationMs: t.durationMs,
        hasLyrics: false,
        cover: t.cover,
        createdAt: t.createdAt,
      })
    ),
    artists: {
      "brain-fm": {
        id: "brain-fm",
        name: "Brain.fm",
        createdAt: 1700000000000,
      },
    },
    playlists: [],
  };
}

/**
 * 6 Relevant Daily Focus Mixes — dynamically shuffled each calendar day!
 * Uses seededRandom(dayKey() + mixId) so every day brings a fresh, deterministic shuffle.
 */
export function getDailyFocusMixes(today = dayKey(Date.now())): MixSummary[] {
  const getShuffled = (pool: BrainFmTrack[], mixId: string, limit = 40): string[] => {
    const rand = seededRandom(
      Number(mixId.split("").reduce((acc, c) => acc + c.charCodeAt(0), 0)) + Number(today.replace(/-/g, ""))
    );
    const copy = [...pool];
    shuffleInPlace(copy, rand);
    return copy.slice(0, limit).map((t) => t.id);
  };

  const deepTracks = allTracks.filter((t) => t.category === "deep-work");
  const creatTracks = allTracks.filter((t) => t.category === "creativity");
  const leaTracks = allTracks.filter((t) => t.category === "learning");
  const motiTracks = allTracks.filter((t) => t.category === "motivation");
  const rainTracks = allTracks.filter((t) => /rain|thunder|nature|wind|storm|night/i.test(t.title));

  const mixes: MixSummary[] = [
    {
      id: "salt-daily",
      title: "Daily Focus Journey",
      description: `Today's calibrated brain.fm focus journey · Shuffled fresh for ${today}`,
      color: "#1a3d82",
      coverTrackIds: getShuffled(allTracks, "salt-daily", 4),
      trackIds: getShuffled(allTracks, "salt-daily", 50),
    },
    {
      id: "salt-deep-work",
      title: "Deep Work Flow",
      description: "Neural phase-locking for intense, uninterrupted focus sessions",
      color: "#0f2b66",
      coverTrackIds: getShuffled(deepTracks, "salt-deep-work", 4),
      trackIds: getShuffled(deepTracks, "salt-deep-work", 50),
    },
    {
      id: "salt-creative",
      title: "Creative Spark & Flow",
      description: "Ambient Lo-Fi and gentle acoustic textures for ideation and creative writing",
      color: "#421869",
      coverTrackIds: getShuffled(creatTracks, "salt-creative", 4),
      trackIds: getShuffled(creatTracks, "salt-creative", 50),
    },
    {
      id: "salt-learning",
      title: "Study & Rapid Encoding",
      description: "Optimized acoustic rhythm to enhance reading speed, retention, and comprehension",
      color: "#124738",
      coverTrackIds: getShuffled(leaTracks, "salt-learning", 4),
      trackIds: getShuffled(leaTracks, "salt-learning", 50),
    },
    {
      id: "salt-rain",
      title: "Rain, Thunder & Night Drift",
      description: "Soothing nature soundscapes: steady downpours, distant thunder, and nightsounds",
      color: "#16324f",
      coverTrackIds: getShuffled(rainTracks.length ? rainTracks : deepTracks, "salt-rain", 4),
      trackIds: getShuffled(rainTracks.length ? rainTracks : deepTracks, "salt-rain", 40),
    },
    {
      id: "salt-momentum",
      title: "High Momentum & Drive",
      description: "Uplifting tempo to conquer creative fatigue and power through deadlines",
      color: "#542c11",
      coverTrackIds: getShuffled(motiTracks.length ? [...motiTracks, ...deepTracks] : deepTracks, "salt-momentum", 4),
      trackIds: getShuffled(motiTracks.length ? [...motiTracks, ...deepTracks] : deepTracks, "salt-momentum", 40),
    },
  ];

  return mixes;
}

export function getDailyFocusMix(id: string, today = dayKey(Date.now())): MixSummary | undefined {
  return getDailyFocusMixes(today).find((m) => m.id === id);
}

/**
 * Builds Home feed sections specifically for Salt mode:
 * 1. Daily Shuffled Mixes
 * 2. Deep Work Soundscapes
 * 3. Creative Flow & Lo-Fi
 * 4. Study & Learning
 */
export function getBrainFmHomeSections(today = dayKey(Date.now())): HomeSection[] {
  const mixes = getDailyFocusMixes(today);
  const deepTracks = allTracks.filter((t) => t.category === "deep-work").slice(0, 20).map((t) => t.id);
  const creatTracks = allTracks.filter((t) => t.category === "creativity").slice(0, 16).map((t) => t.id);
  const leaTracks = allTracks.filter((t) => t.category === "learning").slice(0, 16).map((t) => t.id);
  const rainTracks = allTracks.filter((t) => /rain|thunder|nature|wind|night/i.test(t.title)).slice(0, 16).map((t) => t.id);

  return [
    {
      id: "salt-daily-mixes",
      title: "Your Daily Focus Mixes",
      subtitle: `Curated brain.fm sessions, shuffled fresh daily (${today})`,
      kind: "mixes",
      items: mixes,
    },
    {
      id: "salt-deep-work-section",
      title: "Deep Work Flow",
      subtitle: "Uninterrupted focus soundscapes for high-complexity tasks",
      kind: "tracks",
      items: deepTracks,
    },
    {
      id: "salt-creative-section",
      title: "Creative Flow & Lo-Fi",
      subtitle: "Lo-Fi grooves & atmospheric acoustic soundscapes",
      kind: "tracks",
      items: creatTracks,
    },
    {
      id: "salt-study-section",
      title: "Study & Mental Retention",
      subtitle: "Optimized for study, technical reading, and research",
      kind: "tracks",
      items: leaTracks,
    },
    {
      id: "salt-rain-section",
      title: "Rain, Thunder & Ambient Earth",
      subtitle: "Immersive nature recordings infused with focus neural modulation",
      kind: "tracks",
      items: rainTracks,
    },
  ];
}

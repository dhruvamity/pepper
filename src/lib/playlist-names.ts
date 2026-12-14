/**
 * Short names for the curated playlists. They were imported with long descriptive titles
 * ("Bhatt Camp & Late-Night Noir: Seductive Bollywood") that a Home tile cuts off; the description
 * already carries the detail. Names are swapped as playlists leave the server, and only while the
 * stored name is still the imported one, so renaming a playlist in the app always wins.
 */
import type { Playlist } from "./types";

const SHORT: Record<string, string> = {
  "Fresh Press: New Era Bollywood (2024–2026)": "Fresh Bollywood",
  "Desi Party Bang: Club & Dancefloor Hits": "Desi Bangers",
  "Shaadi Scenes: Sangeet, Baraat & Mehndi": "Shaadi Season",
  "Brampton to Borivali: Punjabi Trap, Drill & Hip-Hop": "Punjabi Trap",
  "Punjabi Tadka: Urban Desi & Bhangra Pop": "Punjabi Tadka",
  "Ishq Forever: Modern Bollywood Love Songs": "Ishq Forever",
  "Long Drive Bollywood: 2000s–2010s Feel-Good & Road Trip": "Long Drive",
  "Bhatt Camp & Late-Night Noir: Seductive Bollywood": "Bollywood Noir",
  "King Khan: The Pure Shah Rukh Khan Anthology": "King Khan",
  "90s & Early 2000s Evergreen Filmi Hits": "90s Evergreen",
  "Indie India: Bedroom Pop, Acoustic & Alt-Desi": "Indie India",
  "Darbaar & Sukoon: Sufi, Qawwali, Ghazals & Folk Melodies": "Sufi Sukoon",
  "Old Is Gold: 1950s–1980s Legends, Kishore Da & Retro Rewind": "Old Is Gold",
  "Saved By God: Devotional, Bhajans & Spiritual": "Bhakti",
  "Velvet Static: Western Indie, Dream Pop & Modern Pop": "Velvet Static",
  "Party On My Mind: Global Club, Reggaeton, Afro-House & Throwbacks": "Global Party",
  "Beast Mode: Drift Phonk, Montagem & Hard Gym": "Beast Mode",
  "Sleep music for deep sleeping": "Deep Sleep",
  "Arijit Singh Mix": "Arijit Singh",
  "Pakistani Voices Mix": "Pakistani Voices",
  "KK & Mohit Chauhan Mix": "KK & Mohit",
  "Indie Acoustic Mix": "Indie Acoustic",
  "Indie Pop Mix": "Indie Pop",
  "Karan Aujla Mix": "Karan Aujla",
  "AP Dhillon Mix": "AP Dhillon",
  "This Is Pritam": "Pritam",
  "This Is A.R. Rahman": "A.R. Rahman",
  "This Is Amit Trivedi": "Amit Trivedi",
  "This Is Shankar-Ehsaan-Loy": "Shankar-Ehsaan-Loy",
  "Barsaat Wali Playlist": "Barsaat",
  "Ghazals & Golden Solos": "Ghazals & Solos",
  "Desi Hip-Hop: Honey Singh & Badshah": "Desi Swag",
  "Latin & Club Throwbacks": "Club Throwbacks",
  "Funk Brasil & Slowed": "Funk Brasil",
  "Trap King Remix Run": "Trap Remixes",
  "Epic Gym Anthems": "Gym Anthems",
  "New Bollywood 2022-26": "New Bollywood",
  "2000s Bollywood Nostalgia": "2000s Nostalgia",
};

const key = (name: string) => name.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();
const byKey = new Map(Object.entries(SHORT).map(([long, short]) => [key(long), short]));

export const shortPlaylistName = (name: string): string => byKey.get(key(name)) ?? name;

/** A curated playlist as listeners see it. Their own playlists keep the name they gave them. */
export function presentPlaylist<T extends Pick<Playlist, "name" | "shared">>(playlist: T): T {
  if (!playlist.shared) return playlist;
  const name = shortPlaylistName(playlist.name);
  return name === playlist.name ? playlist : { ...playlist, name };
}

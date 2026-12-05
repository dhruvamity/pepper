import { BookOpenIcon, BrainIcon, CloudRainIcon, CompassIcon, FireIcon, SparkleIcon } from "../icons";

/** Salt's six focus mixes. Colour marks the category; it never appears on buttons. */
export const SALT_MIXES = [
  { id: "salt-daily", label: "Daily Focus Journey", icon: CompassIcon, tone: "text-cat-focus" },
  { id: "salt-deep-work", label: "Deep Work Flow", icon: BrainIcon, tone: "text-cat-deep" },
  { id: "salt-creative", label: "Creative Spark & Lo-Fi", icon: SparkleIcon, tone: "text-cat-creative" },
  { id: "salt-learning", label: "Study & Encoding", icon: BookOpenIcon, tone: "text-cat-learning" },
  { id: "salt-rain", label: "Rain, Thunder & Drift", icon: CloudRainIcon, tone: "text-cat-rain" },
  { id: "salt-momentum", label: "Momentum & Drive", icon: FireIcon, tone: "text-cat-momentum" },
] as const;

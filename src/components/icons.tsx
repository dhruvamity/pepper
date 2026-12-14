/**
 * Pepper's one import point for icons: Phosphor, the set the shared widget kit draws from.
 * Regular weight marks inactive states and fill marks active ones. The server-safe entry works
 * in both server and client components.
 */
import {
  ArrowClockwiseIcon as PhRetry,
  ArrowDownIcon as PhArrowDown,
  ArrowRightIcon as PhArrowRight,
  BellRingingIcon as PhBell,
  BookOpenIcon as PhBookOpen,
  BrainIcon as PhBrain,
  BooksIcon as PhBooks,
  BroadcastIcon as PhBroadcast,
  CaretDownIcon as PhCaretDown,
  CaretLeftIcon as PhCaretLeft,
  CaretRightIcon as PhCaretRight,
  ChartBarIcon as PhChartBar,
  ChartBarHorizontalIcon as PhStack,
  CalendarBlankIcon as PhCalendar,
  CheckCircleIcon as PhCheckCircle,
  CheckIcon as PhCheck,
  ClockCounterClockwiseIcon as PhHistory,
  ClockIcon as PhClock,
  CloudRainIcon as PhCloudRain,
  CompassIcon as PhCompass,
  CopyIcon as PhCopy,
  CrownIcon as PhCrown,
  DotsSixVerticalIcon as PhGrip,
  DotsThreeIcon as PhDots,
  FireIcon as PhFire,
  FunnelIcon as PhFunnel,
  GaugeIcon as PhGauge,
  GearIcon as PhGear,
  GlobeIcon as PhGlobe,
  HardDrivesIcon as PhStorage,
  HeadphonesIcon as PhHeadphones,
  HeartIcon as PhHeart,
  HouseIcon as PhHouse,
  InfoIcon as PhInfo,
  LinkSimpleIcon as PhLink,
  ListIcon as PhList,
  ListPlusIcon as PhListPlus,
  LockSimpleIcon as PhLock,
  MagnifyingGlassIcon as PhSearch,
  MicrophoneStageIcon as PhMicrophone,
  MinusIcon as PhMinus,
  MoonIcon as PhMoon,
  MusicNoteIcon as PhMusicNote,
  PauseIcon as PhPause,
  PencilSimpleIcon as PhPencil,
  PictureInPictureIcon as PhPip,
  PlanetIcon as PhPlanet,
  PlayIcon as PhPlay,
  PlusCircleIcon as PhPlusCircle,
  PlusIcon as PhPlus,
  PulseIcon as PhPulse,
  QrCodeIcon as PhQrCode,
  QueueIcon as PhQueue,
  RepeatIcon as PhRepeat,
  RepeatOnceIcon as PhRepeatOnce,
  ShareNetworkIcon as PhShare,
  ShuffleIcon as PhShuffle,
  SignOutIcon as PhSignOut,
  SkipBackIcon as PhSkipBack,
  SkipForwardIcon as PhSkipForward,
  SlidersHorizontalIcon as PhSliders,
  SparkleIcon as PhSparkle,
  SpeakerHifiIcon as PhSpeakerHifi,
  SpeakerHighIcon as PhSpeakerHigh,
  SpeakerLowIcon as PhSpeakerLow,
  SpeakerXIcon as PhSpeakerX,
  SquaresFourIcon as PhSquares,
  StopIcon as PhStop,
  TargetIcon as PhTarget,
  TimerIcon as PhTimer,
  TrashIcon as PhTrash,
  TrendDownIcon as PhTrendDown,
  TrendUpIcon as PhTrendUp,
  UploadSimpleIcon as PhUpload,
  UserIcon as PhUser,
  UserPlusIcon as PhUserPlus,
  UsersIcon as PhUsers,
  VinylRecordIcon as PhVinyl,
  WarningIcon as PhWarning,
  WarningOctagonIcon as PhWarningOctagon,
  XIcon as PhX,
} from "@phosphor-icons/react/ssr";
import type { Icon as PhosphorIcon, IconProps as PhosphorProps } from "@phosphor-icons/react";

type P = Omit<PhosphorProps, "ref">;
type Filled = P & { filled?: boolean };

function make(Glyph: PhosphorIcon, fixed?: P["weight"]) {
  function PepperIcon({ filled, size = 24, weight, ...rest }: Filled) {
    return <Glyph size={size} weight={weight ?? fixed ?? (filled ? "fill" : "regular")} aria-hidden="true" {...rest} />;
  }
  return PepperIcon;
}

export const HomeIcon = make(PhHouse);
export const LibraryIcon = make(PhBooks);
export const HeartIcon = make(PhHeart);
export const UsersIcon = make(PhUsers);
export const ChartIcon = make(PhChartBar);
export const SettingsIcon = make(PhGear);

export const SearchIcon = ({ bold, ...p }: P & { bold?: boolean }) => <PhSearch size={24} weight={bold ? "bold" : "regular"} aria-hidden="true" {...p} />;

export const PlayIcon = make(PhPlay, "fill");
export const PauseIcon = make(PhPause, "fill");
export const NextIcon = make(PhSkipForward, "fill");
export const PrevIcon = make(PhSkipBack, "fill");
export const ShuffleIcon = make(PhShuffle);
export const RepeatIcon = ({ one, ...p }: P & { one?: boolean }) => {
  const Glyph = one ? PhRepeatOnce : PhRepeat;
  return <Glyph size={24} aria-hidden="true" {...p} />;
};
export const VolumeIcon = ({ level, ...p }: P & { level: number }) => {
  const Glyph = level === 0 ? PhSpeakerX : level > 0.5 ? PhSpeakerHigh : PhSpeakerLow;
  return <Glyph size={24} aria-hidden="true" {...p} />;
};

export const ArrowDownIcon = make(PhArrowDown, "bold");
export const ArrowRightIcon = make(PhArrowRight);
export const BellIcon = make(PhBell, "fill");
export const BookOpenIcon = make(PhBookOpen);
export const BrainIcon = make(PhBrain);
export const PlanetIcon = make(PhPlanet);
export const CheckCircleIcon = make(PhCheckCircle, "fill");
export const CheckIcon = make(PhCheck, "bold");
export const ChevronDownIcon = make(PhCaretDown, "bold");
export const ChevronLeftIcon = make(PhCaretLeft, "bold");
export const ChevronRightIcon = make(PhCaretRight, "bold");
export const ClockIcon = make(PhClock);
export const CloseIcon = make(PhX);
export const CloudRainIcon = make(PhCloudRain);
export const CompassIcon = make(PhCompass);
export const CopyIcon = make(PhCopy);
export const CrownIcon = make(PhCrown, "fill");
export const EditIcon = make(PhPencil);
export const FireIcon = make(PhFire);
export const FunnelIcon = make(PhFunnel, "fill");
export const GaugeIcon = make(PhGauge, "fill");
export const RetryIcon = make(PhRetry, "bold");
export const StorageIcon = make(PhStorage, "fill");
export const TrendDownIcon = make(PhTrendDown, "bold");
export const TrendUpIcon = make(PhTrendUp, "bold");
export const GlobeIcon = make(PhGlobe);
export const GridIcon = make(PhSquares);
export const GripIcon = make(PhGrip, "bold");
export const HeadphonesIcon = make(PhHeadphones);
export const HistoryIcon = make(PhHistory);
export const InfoIcon = make(PhInfo, "fill");
export const LinkIcon = make(PhLink);
export const ListIcon = make(PhList);
export const ListPlusIcon = make(PhListPlus);
export const LockIcon = make(PhLock);
export const LogoutIcon = make(PhSignOut);
export const LyricsIcon = make(PhMicrophone);
export const MinusIcon = make(PhMinus, "bold");
export const MoonIcon = make(PhMoon, "fill");
export const MoreIcon = make(PhDots, "bold");
export const MusicNoteIcon = make(PhMusicNote);
export const PopOutIcon = make(PhPip);
export const PlusCircleIcon = make(PhPlusCircle);
export const PlusIcon = make(PhPlus);
export const PulseIcon = make(PhPulse, "bold");
export const QrCodeIcon = make(PhQrCode);
export const QueueIcon = make(PhQueue);
export const RadioIcon = make(PhBroadcast);
export const ShareIcon = make(PhShare);
export const SparkleIcon = make(PhSparkle);
export const SpeakerIcon = make(PhSpeakerHifi);
export const SlidersIcon = make(PhSliders, "bold");
export const CalendarIcon = make(PhCalendar, "fill");
export const StackIcon = make(PhStack, "fill");
export const StopIcon = make(PhStop, "fill");
export const TargetIcon = make(PhTarget, "fill");
export const TimerIcon = make(PhTimer, "fill");
export const TrashIcon = make(PhTrash);
export const UploadIcon = make(PhUpload);
export const ArtistIcon = make(PhUser);
export const AlbumIcon = make(PhVinyl);
export const UserPlusIcon = make(PhUserPlus);
export const WarningIcon = make(PhWarning, "fill");
export const ErrorIcon = make(PhWarningOctagon, "fill");
export const DismissIcon = make(PhX, "bold");

/** Pepper's own mark: a chili. Used by the logo and the Liked Songs tile. */
export function PepperGlyph({ size = 24, ...rest }: { size?: number } & React.SVGProps<SVGSVGElement>) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="currentColor" aria-hidden="true" {...rest}>
      <path d="M41.5 21.5c7.6.2 12.6 5.7 11.6 13.4C51.2 49.2 36.4 58 15.6 56.4c-3-.2-3.6-3.9-.8-4.9C26 47.4 29.8 41.6 31.3 33c1.2-7 4.5-11.6 10.2-11.5Z" />
      <path d="M43.5 21c-.4-6.8 2.6-11.4 9-13.5" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}

export function Logo({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 font-display font-semibold tracking-tight ${className}`}>
      <span className="grid h-[1.6em] w-[1.6em] place-items-center rounded-full bg-accent text-on-accent">
        <PepperGlyph className="h-[1.1em] w-[1.1em]" />
      </span>
      <span>Pepper</span>
    </span>
  );
}

export function ExplicitBadge() {
  return (
    <span className="mr-1 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-[3px] bg-essential/65 text-[9px] font-bold text-chrome" title="Explicit" role="img" aria-label="Explicit">
      E
    </span>
  );
}

export function Equalizer({ playing = true, className = "" }: { playing?: boolean; className?: string }) {
  return (
    <span className={`inline-flex h-3.5 items-end gap-[2px] ${className}`} role="img" aria-label="Now playing">
      {[0, 0.2, 0.4, 0.1].map((d, i) => (
        <span
          key={i}
          className="w-[3px] origin-bottom rounded-[1px] bg-accent"
          style={{ height: "100%", animation: playing ? `eq 0.9s ${d}s ease-in-out infinite` : "none", transform: playing ? undefined : "scaleY(0.35)" }}
        />
      ))}
    </span>
  );
}

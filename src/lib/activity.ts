import type { UserProfile } from "./types";

export function activityPrivacy(profile?: Pick<UserProfile, "activitySharing" | "activityAudience" | "activityVisibleTo"> | null) {
  return {
    activitySharing: profile?.activitySharing ?? true,
    activityAudience: profile?.activityAudience ?? (profile?.activityVisibleTo ? "selected" as const : "contacts" as const),
    activityVisibleTo: profile?.activityVisibleTo ?? [],
  };
}

export function publishesActivity(profile: Parameters<typeof activityPrivacy>[0]) {
  const privacy = activityPrivacy(profile);
  return privacy.activitySharing && (privacy.activityAudience === "contacts" || privacy.activityVisibleTo.length > 0);
}

/** Whether this listener's activity may be shown to an accepted contact. */
export function sharesActivityWith(profile: Parameters<typeof activityPrivacy>[0], viewerUid: string) {
  const privacy = activityPrivacy(profile);
  return privacy.activitySharing && (privacy.activityAudience === "contacts" || privacy.activityVisibleTo.includes(viewerUid));
}

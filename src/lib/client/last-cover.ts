/** Only the colour of the last cover played is kept, so the login screen can take it after sign-out. */
export const LAST_COVER = "pepper.lastCoverColor";

export function rememberCover(color: string | undefined) {
  if (!color) return;
  try {
    localStorage.setItem(LAST_COVER, color);
  } catch {
    /* storage may be disabled */
  }
}

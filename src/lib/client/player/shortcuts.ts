import { useUI } from "@/lib/client/ui";
import { usePlayer } from "./store";

/** The last control was used with a mouse or finger, so its leftover focus means nothing. */
let byPointer = false;
const onPointer = () => { byPointer = true; };
const onTab = (e: KeyboardEvent) => { if (e.key === "Tab") byPointer = false; };

/** Listen for the player's shortcuts in a window (the page, or the floating player). */
export function bindShortcuts(win: Window) {
  win.addEventListener("pointerdown", onPointer, { capture: true });
  win.addEventListener("keydown", onTab, { capture: true });
  win.addEventListener("keydown", playerShortcut);
  return () => {
    win.removeEventListener("pointerdown", onPointer, { capture: true });
    win.removeEventListener("keydown", onTab, { capture: true });
    win.removeEventListener("keydown", playerShortcut);
  };
}

function playerShortcut(e: KeyboardEvent) {
  const el = e.target as HTMLElement | null;
  // Space right after clicking Next should pause, not press Next again.
  if (e.code === "Space" && byPointer && el && ["BUTTON", "A"].includes(el.tagName) && !el.closest("[aria-modal]")) {
    e.preventDefault();
    el.blur();
    usePlayer.getState().toggle();
    return;
  }
  if (el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(el.tagName))) return;
  const s = usePlayer.getState();
  if (e.code === "Space") {
    e.preventDefault();
    s.toggle();
  } else if (e.code === "ArrowRight" && (e.metaKey || e.ctrlKey)) s.next();
  else if (e.code === "ArrowLeft" && (e.metaKey || e.ctrlKey)) s.prev();
  else if (e.code === "ArrowRight" && e.shiftKey) s.seek(s.position + 10_000);
  else if (e.code === "ArrowLeft" && e.shiftKey) s.seek(Math.max(0, s.position - 10_000));
  else if (e.key === "m" && !e.metaKey && !e.ctrlKey && !e.altKey) s.toggleMute();
  else if (e.key === "?") useUI.getState().setShortcutsOpen(!useUI.getState().shortcutsOpen);
}

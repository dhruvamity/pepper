"use client";

import { useEffect, useRef } from "react";

interface CloseWatcherLike extends EventTarget {
  destroy(): void;
}
declare global {
  interface Window {
    CloseWatcher?: new () => CloseWatcherLike;
  }
}

/** Everything open right now, newest last: only the top one answers. */
const stack: { close(): void }[] = [];

/**
 * Close the topmost layer (full player, queue, sheet) on Escape, and on Android's Back button or
 * gesture, which would otherwise leave the page with the layer still open.
 */
export function useCloseRequest(open: boolean, onClose: () => void) {
  const latest = useRef(onClose);
  useEffect(() => {
    latest.current = onClose;
  });
  useEffect(() => {
    if (!open) return;
    const layer = { close: () => latest.current() };
    stack.push(layer);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || stack.at(-1) !== layer) return;
      e.preventDefault(); // Escape is also a close request in Chromium: answer it once
      layer.close();
    };
    window.addEventListener("keydown", onKey);
    const watcher = window.CloseWatcher ? new window.CloseWatcher() : null;
    watcher?.addEventListener("close", () => layer.close());
    return () => {
      window.removeEventListener("keydown", onKey);
      watcher?.destroy();
      stack.splice(stack.indexOf(layer), 1);
    };
  }, [open]);
}

"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { Toast, ToastKind } from "@/lib/client/toast";
import { CheckCircleIcon, DismissIcon, ErrorIcon, InfoIcon, WarningIcon } from "../../icons";
import { cx } from "../cx";
import { Plate } from "../plate";

/** From the Components kit's Status Toaster; sample data and the trigger panel are gone. */
export const meta = {
  id: "notifications-status-toaster",
  name: "Status Toaster",
  description: "Toasts in four statuses, each its own plate: neutral for routine confirmations, tinted for problems.",
  notes: [
    "Success mint, warning amber, error ember-red, info the theme accent.",
    "Hovering or focusing a toast pauses its countdown.",
    "The column announces new toasts politely; errors use role=alert.",
  ],
} as const;

const DURATION: Record<ToastKind, number> = { success: 4000, info: 4500, warning: 6500, error: 7000 };
const HUE: Record<ToastKind, string> = { success: "var(--color-success)", info: "var(--color-accent)", warning: "var(--color-warning)", error: "var(--color-danger)" };
const ICON = { success: CheckCircleIcon, info: InfoIcon, warning: WarningIcon, error: ErrorIcon };

function ToastPlate({ toast, onClose }: { toast: Toast; onClose: (id: number) => void }) {
  const [paused, setPaused] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const duration = DURATION[toast.kind];
  const left = useRef(duration);
  const tinted = toast.kind === "error" || toast.kind === "warning";
  const Glyph = ICON[toast.kind];

  useEffect(() => {
    if (paused || leaving) return;
    const started = Date.now();
    const timer = setTimeout(() => setLeaving(true), left.current);
    return () => {
      clearTimeout(timer);
      left.current = Math.max(600, left.current - (Date.now() - started));
    };
  }, [paused, leaving]);

  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => onClose(toast.id), 260);
    return () => clearTimeout(timer);
  }, [leaving, onClose, toast.id]);

  return (
    <div
      className={cx("pointer-events-auto w-full max-w-[380px]", leaving ? "animate-pop-out" : "animate-pop-in")}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <Plate float hue={HUE[toast.kind]} glow={tinted ? 0.42 : 0.07} className="py-3 pl-4 pr-2.5">
        <div role={toast.kind === "error" ? "alert" : "status"} className="flex min-h-7 items-center gap-3">
          <Glyph size={20} className="shrink-0" style={{ color: HUE[toast.kind] }} />
          <span className="min-w-0 flex-1 text-sm font-semibold">{toast.title}</span>
          <button type="button" aria-label={`Dismiss ${toast.title}`} onClick={() => setLeaving(true)} className="grid h-7 w-7 shrink-0 place-items-center rounded-full text-subdued">
            <DismissIcon size={12} />
          </button>
        </div>
        <div aria-hidden className="absolute inset-x-4 bottom-1 h-0.5 overflow-hidden rounded-full bg-hair">
          <div
            className="h-full origin-left rounded-full"
            style={{ backgroundColor: HUE[toast.kind], opacity: paused ? 0.5 : 0.9, animation: `toast-countdown ${duration}ms linear both`, animationPlayState: paused ? "paused" : "running" } as CSSProperties}
          />
        </div>
      </Plate>
    </div>
  );
}

export function StatusToaster({ toasts, onDismiss, className }: { toasts: Toast[]; onDismiss: (id: number) => void; className?: string }) {
  return (
    <div role="region" aria-label="Messages" aria-live="polite" className={cx("pointer-events-none flex flex-col items-center gap-2", className)}>
      {toasts.map((toast) => (
        <ToastPlate key={toast.id} toast={toast} onClose={onDismiss} />
      ))}
    </div>
  );
}

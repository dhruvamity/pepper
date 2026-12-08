"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { mix } from "../kit/color";
import { cx } from "../kit/cx";
import { Plate } from "../kit/plate";

const EXIT_MS = 240;
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';
/** Open sheets, newest last: only the top one answers Escape and traps Tab. */
const stack: object[] = [];

interface SheetProps {
  open: boolean;
  onClose: () => void;
  children: React.ReactNode;
  label: string;
  wide?: boolean;
}

/**
 * Bottom sheet on phones, centred dialog on larger screens. Focus moves in while it is open and
 * returns afterwards. Keep it mounted and flip `open` so it can animate out; the last content
 * stays on screen while it leaves.
 */
export function Sheet({ open, onClose, children, label, wide }: SheetProps) {
  const [phase, setPhase] = useState<"open" | "leaving" | "closed">(open ? "open" : "closed");
  const [kept, setKept] = useState({ children, label, wide });
  if (open && phase !== "open") setPhase("open");
  if (!open && phase === "open") setPhase("leaving");
  if (open && (kept.children !== children || kept.label !== label || kept.wide !== wide)) setKept({ children, label, wide });

  useEffect(() => {
    if (phase !== "leaving") return;
    const timer = setTimeout(() => setPhase("closed"), EXIT_MS);
    return () => clearTimeout(timer);
  }, [phase]);

  if (phase === "closed" || typeof document === "undefined") return null;
  const shown = open ? { children, label, wide } : kept;
  return createPortal(<SheetLayer {...shown} leaving={!open} onClose={onClose} />, document.body);
}

function SheetLayer({ leaving, onClose, children, label, wide }: Omit<SheetProps, "open"> & { leaving: boolean }) {
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });

  useEffect(() => {
    if (leaving) return;
    const token = {};
    stack.push(token);
    const returnTo = document.activeElement as HTMLElement | null;
    const node = panel.current;
    if (node && !node.contains(document.activeElement)) node.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (stack.at(-1) !== token || !node) return;
      if (e.key === "Escape") close.current();
      if (e.key !== "Tab") return;
      const items = [...node.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.getClientRects().length > 0);
      if (!items.length) return e.preventDefault();
      const at = items.indexOf(document.activeElement as HTMLElement);
      if (e.shiftKey ? at <= 0 : at === -1 || at === items.length - 1) {
        e.preventDefault();
        items[e.shiftKey ? items.length - 1 : 0].focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      stack.splice(stack.indexOf(token), 1);
      // Give focus back only if nothing else (such as a sheet opened from this one) has taken it.
      const active = document.activeElement;
      if (returnTo?.isConnected && (!active || active === document.body || node?.contains(active))) returnTo.focus({ preventScroll: true });
    };
  }, [leaving]);

  return (
    <div
      className={cx("fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-4", leaving && "pointer-events-none")}
      role="dialog"
      aria-modal="true"
      aria-label={label}
      aria-hidden={leaving || undefined}
      inert={leaving}
    >
      <button type="button" tabIndex={-1} aria-label="Close" className={cx("absolute inset-0 bg-black/70 backdrop-blur-sm", leaving ? "animate-fade-out" : "animate-fade-in")} onClick={onClose} />
      <Plate
        float
        hue="var(--color-accent)"
        glow={0.1}
        grain
        className={cx("flex max-h-[88dvh] w-full flex-col overflow-hidden rounded-b-none rounded-t-sheet sm:rounded-sheet", leaving ? "animate-slide-down sm:animate-pop-out" : "animate-slide-up sm:animate-pop-in", wide ? "sm:max-w-2xl" : "sm:max-w-md")}
      >
        <div ref={panel} tabIndex={-1} className="no-scrollbar min-h-0 overflow-y-auto pb-[max(16px,env(safe-area-inset-bottom))] outline-none sm:pb-2">
          <div aria-hidden className="mx-auto mt-2.5 h-1 w-10 rounded-full sm:hidden" style={{ backgroundColor: mix("white", 22) }} />
          {children}
        </div>
      </Plate>
    </div>
  );
}

export function SheetItem({ icon, children, onClick, danger }: { icon?: React.ReactNode; children: React.ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} className={cx("flex w-full items-center gap-4 px-5 py-3 text-left text-[15px] font-medium", danger ? "text-danger" : "text-essential")}>
      <span aria-hidden className="flex w-6 shrink-0 justify-center text-subdued">
        {icon}
      </span>
      <span className="min-w-0 flex-1">{children}</span>
    </button>
  );
}

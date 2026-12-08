"use client";

import { useToasts } from "@/lib/client/toast";
import { StatusToaster } from "../kit/widgets/status-toaster";

export function Toaster() {
  const toasts = useToasts((s) => s.toasts);
  const dismiss = useToasts((s) => s.dismiss);
  return (
    <StatusToaster
      toasts={toasts}
      onDismiss={dismiss}
      className="fixed inset-x-0 bottom-[calc(var(--bottom-nav-h)+var(--mini-player-h)+env(safe-area-inset-bottom)+16px)] z-[80] px-4 md:bottom-[calc(var(--player-bar-h)+16px)]"
    />
  );
}

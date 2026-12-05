"use client";

import { create } from "zustand";

export type ToastKind = "success" | "warning" | "info" | "error";

export interface Toast {
  id: number;
  title: string;
  kind: ToastKind;
}

interface ToastState {
  toasts: Toast[];
  push(title: string, kind?: ToastKind): void;
  dismiss(id: number): void;
}

let seq = 0;
const MAX = 4;

/** The list behind the Status Toaster. The toaster runs each countdown, so it can pause on hover. */
export const useToasts = create<ToastState>((set) => ({
  toasts: [],
  push(title, kind = "success") {
    const id = ++seq;
    set((s) => ({ toasts: [...s.toasts.filter((t) => t.title !== title).slice(1 - MAX), { id, title, kind }] }));
  },
  dismiss(id) {
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },
}));

export function toast(title: string, kind: ToastKind = "success") {
  useToasts.getState().push(title, kind);
}

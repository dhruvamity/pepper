"use client";

import { create } from "zustand";

export type AppMode = "pepper" | "salt";

interface ModeState {
  mode: AppMode;
  setMode: (mode: AppMode) => void;
  toggleMode: () => void;
}

const STORAGE_KEY = "pepper.appMode";

function applyThemeToDOM(mode: AppMode) {
  if (typeof document === "undefined") return;
  const isSalt = mode === "salt";
  document.documentElement.classList.toggle("theme-salt", isSalt);
  document.documentElement.setAttribute("data-theme", mode);
  
  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute("content", isSalt ? "#03060d" : "#000000");
  }
}

export const useAppMode = create<ModeState>((set, get) => ({
  mode: "pepper",
  setMode: (mode: AppMode) => {
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // storage disabled
    }
    applyThemeToDOM(mode);
    set({ mode });
  },
  toggleMode: () => {
    const next = get().mode === "pepper" ? "salt" : "pepper";
    get().setMode(next);
  },
}));

export function initAppMode() {
  if (typeof window === "undefined") return;
  try {
    const saved = localStorage.getItem(STORAGE_KEY) as AppMode | null;
    const mode = saved === "salt" ? "salt" : "pepper";
    useAppMode.setState({ mode });
    applyThemeToDOM(mode);
  } catch {
    // ignore
  }
}

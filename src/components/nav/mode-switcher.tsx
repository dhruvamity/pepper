"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useAppMode, type AppMode } from "@/lib/client/mode";

export function ModeSwitcher() {
  const { mode, setMode } = useAppMode();
  const [hovered, setHovered] = useState(false);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isSalt = mode === "salt";

  const handleMouseEnter = () => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    setHovered(true);
  };

  const handleMouseLeave = () => {
    hoverTimer.current = setTimeout(() => {
      setHovered(false);
    }, 300);
  };

  useEffect(() => {
    return () => {
      if (hoverTimer.current) clearTimeout(hoverTimer.current);
    };
  }, []);

  return (
    <div
      className="relative mb-5 px-6"
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      {/* Primary Logo Header */}
      <div className="flex items-center justify-between">
        <Link href="/" className="group flex items-center gap-2.5 text-2xl font-extrabold tracking-tight transition-transform duration-200">
          {isSalt ? (
            /* Salt Cosmic Logo */
            <div className="relative flex items-center gap-2.5">
              <div className="relative flex h-8 w-8 items-center justify-center">
                {/* Orbital Ring with continuous subtle spin */}
                <span className="absolute inset-0 rounded-full border border-[#4F9DFF]/40 border-t-[#70b0ff] animate-[spin_8s_linear_infinite]" />
                <span className="h-5 w-5 rounded-full bg-gradient-to-tr from-[#0c1f4a] via-[#1a3d82] to-[#4F9DFF] shadow-[0_0_12px_rgba(79,157,255,0.7)]" />
                <span className="absolute h-1.5 w-1.5 rounded-full bg-white shadow-[0_0_6px_#fff]" />
              </div>
              <span className="bg-gradient-to-r from-white via-[#93c5fd] to-[#4F9DFF] bg-clip-text text-transparent">
                Salt
              </span>
              <span className="rounded-full bg-[#4F9DFF]/20 border border-[#4F9DFF]/30 px-1.5 py-0.5 text-[9px] font-bold text-[#4F9DFF] uppercase tracking-wider">
                Cosmos
              </span>
            </div>
          ) : (
            /* Pepper Green Logo */
            <div className="flex items-center gap-2">
              <svg viewBox="0 0 64 64" className="h-[1.5em] w-[1.5em] transition-transform duration-300 group-hover:rotate-12" aria-hidden="true">
                <circle cx="32" cy="32" r="32" fill="#1ed760" />
                <path d="M24 44V22.5c0-1.2.8-2.2 2-2.4l14-2.8c1.5-.3 3 .9 3 2.4V38" fill="none" stroke="#000" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
                <circle cx="20" cy="44" r="5" fill="#000" />
                <circle cx="38.5" cy="38" r="5" fill="#000" />
              </svg>
              <span className="text-white">Pepper</span>
            </div>
          )}
        </Link>
      </div>

      {/* Creative Visual Icon Moving Option Switcher (Reveals on Hover) */}
      <div
        className={`absolute left-4 top-10 z-50 w-[240px] rounded-2xl border p-2.5 shadow-2xl backdrop-blur-2xl transition-all duration-300 ${
          hovered ? "pointer-events-auto opacity-100 translate-y-0 scale-100" : "pointer-events-none opacity-0 -translate-y-2 scale-95"
        } ${
          isSalt
            ? "border-[#4F9DFF]/30 bg-[#070e20]/95 shadow-[0_12px_36px_rgba(0,0,0,0.8),0_0_20px_rgba(79,157,255,0.25)]"
            : "border-white/10 bg-[#181818]/95 shadow-[0_12px_36px_rgba(0,0,0,0.8)]"
        }`}
      >
        <div className="mb-2 px-1 text-[10px] font-bold uppercase tracking-wider text-subdued flex items-center justify-between">
          <span>Switch Universe</span>
          <span className="text-[9px] text-accent font-semibold">{isSalt ? "Brain.fm Focus" : "Music & Songs"}</span>
        </div>

        {/* The Moving Track Slider */}
        <div className="relative flex rounded-xl bg-black/60 p-1 border border-white/5">
          {/* Animated Gliding Capsule */}
          <div
            className={`absolute top-1 bottom-1 w-[calc(50%-4px)] rounded-lg transition-all duration-300 ease-out shadow-md ${
              isSalt
                ? "left-[calc(50%+2px)] bg-gradient-to-r from-[#173060] to-[#254d99] border border-[#4F9DFF]/50 shadow-[0_0_15px_rgba(79,157,255,0.4)]"
                : "left-1 bg-gradient-to-r from-[#144a27] to-[#1ed760]/80 border border-[#1ed760]/40 shadow-[0_0_15px_rgba(30,215,96,0.3)]"
            }`}
          />

          {/* Pepper Option Button */}
          <button
            type="button"
            onClick={() => setMode("pepper")}
            className={`relative z-10 flex flex-1 items-center justify-center gap-1.5 py-2 text-xs font-bold transition-colors ${
              !isSalt ? "text-white" : "text-subdued hover:text-white"
            }`}
          >
            <span className={`inline-block transition-transform duration-300 ${!isSalt ? "scale-110" : "opacity-60"}`}>
              🌶️
            </span>
            <span>Pepper</span>
          </button>

          {/* Salt Option Button */}
          <button
            type="button"
            onClick={() => setMode("salt")}
            className={`relative z-10 flex flex-1 items-center justify-center gap-1.5 py-2 text-xs font-bold transition-colors ${
              isSalt ? "text-white" : "text-subdued hover:text-white"
            }`}
          >
            <span className={`inline-block transition-transform duration-300 ${isSalt ? "scale-110" : "opacity-60"}`}>
              🪐
            </span>
            <span>Salt</span>
          </button>
        </div>

        <div className="mt-2 text-center text-[10px] leading-tight text-subdued/80 px-1">
          {isSalt
            ? "Salt is active · 570+ brain.fm focus soundscapes & daily shuffled mixes"
            : "Pepper is active · Your personal song library, artists & albums"}
        </div>
      </div>
    </div>
  );
}

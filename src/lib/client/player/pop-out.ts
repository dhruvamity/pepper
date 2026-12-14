"use client";

/**
 * A player that floats above other apps. Desktop Chromium and Firefox get a small always-on-top
 * window with Pepper's own controls (Document Picture-in-Picture). Android has no such window, so there the
 * cover and title are painted into a video and shown in the system's floating bubble, whose
 * previous, play and next buttons come from the media session. Safari has neither.
 */
import { create } from "zustand";
import { toast } from "@/lib/client/toast";
import { isApple } from "./media-session";

interface PipWindowApi {
  requestWindow(options: { width: number; height: number }): Promise<Window>;
}
interface FrameTrack extends MediaStreamTrack {
  writable: WritableStream<VideoFrame>;
}
declare global {
  interface Window {
    documentPictureInPicture?: PipWindowApi;
    MediaStreamTrackGenerator?: new (init: { kind: "video" }) => FrameTrack;
  }
}

export type PopOutKind = "window" | "bubble";

export function popOutKind(): PopOutKind | null {
  if (typeof window === "undefined" || isApple()) return null;
  if (window.documentPictureInPicture) return "window";
  return document.pictureInPictureEnabled && window.MediaStreamTrackGenerator ? "bubble" : null;
}

export interface BubbleArt {
  title: string;
  artists: string;
  cover?: string;
  /** 0..1 */
  progress: number;
}

interface PopOut {
  /** The floating window, for React to render into. */
  win: Window | null;
  bubble: boolean;
}
export const usePopOut = create<PopOut>(() => ({ win: null, bubble: false }));

/** Carry the page's styles and theme into the floating window. */
function copyStyles(to: Document) {
  for (const sheet of document.styleSheets) {
    if (sheet.href) {
      const link = to.createElement("link");
      link.rel = "stylesheet";
      link.href = sheet.href;
      to.head.append(link);
    } else {
      const style = to.createElement("style");
      style.textContent = [...sheet.cssRules].map((rule) => rule.cssText).join("\n");
      to.head.append(style);
    }
  }
}
export function copyTheme(to: Document) {
  const from = document.documentElement;
  to.documentElement.className = from.className;
  to.documentElement.lang = from.lang;
  to.documentElement.dataset.theme = from.dataset.theme ?? "pepper";
}

const WIDTH = 480;
const HEIGHT = 270;
let bubble: { video: HTMLVideoElement; canvas: HTMLCanvasElement; writer: WritableStreamDefaultWriter<VideoFrame>; track: MediaStreamTrack } | null = null;
let cover: { src: string; image: HTMLImageElement } | null = null;
let lastArt: BubbleArt | null = null;

function fit(g: CanvasRenderingContext2D, text: string, width: number) {
  if (g.measureText(text).width <= width) return text;
  let end = text.length;
  while (end > 1 && g.measureText(`${text.slice(0, end)}…`).width > width) end--;
  return `${text.slice(0, end).trimEnd()}…`;
}

/** Draw the current song into the bubble. Painted by hand: a hidden page renders no frames of its own. */
export function paintBubble(art: BubbleArt) {
  lastArt = art;
  if (!bubble) return;
  if (art.cover && cover?.src !== art.cover) {
    const image = new Image();
    image.onload = () => lastArt && lastArt.cover === art.cover && paintBubble(lastArt);
    image.src = art.cover;
    cover = { src: art.cover, image };
  }
  const g = bubble.canvas.getContext("2d")!;
  const css = getComputedStyle(document.documentElement);
  const color = (name: string) => css.getPropertyValue(`--color-${name}`).trim();
  const font = getComputedStyle(document.body).fontFamily;
  g.fillStyle = color("surface");
  g.fillRect(0, 0, WIDTH, HEIGHT);
  const art0 = 178;
  const pad = 24;
  if (art.cover && cover?.image.complete && cover.image.naturalWidth) g.drawImage(cover.image, pad, pad, art0, art0);
  else {
    g.fillStyle = color("accent");
    g.fillRect(pad, pad, art0, art0);
  }
  const x = pad + art0 + 20;
  const room = WIDTH - x - pad;
  g.textBaseline = "alphabetic";
  g.fillStyle = color("essential");
  g.font = `600 30px ${font}`;
  g.fillText(fit(g, art.title, room), x, 108);
  g.fillStyle = color("subdued");
  g.font = `400 22px ${font}`;
  g.fillText(fit(g, art.artists, room), x, 144);
  g.globalAlpha = 0.25;
  g.fillRect(pad, HEIGHT - 34, WIDTH - pad * 2, 6);
  g.globalAlpha = 1;
  g.fillStyle = color("accent");
  g.fillRect(pad, HEIGHT - 34, (WIDTH - pad * 2) * Math.min(1, Math.max(0, art.progress)), 6);
  bubble.writer.write(new VideoFrame(bubble.canvas, { timestamp: Math.round(performance.now() * 1000) })).catch(() => {});
}

function dropBubble() {
  const b = bubble;
  bubble = null;
  usePopOut.setState({ bubble: false });
  if (!b) return;
  b.writer.close().catch(() => {});
  b.track.stop();
  b.video.srcObject = null;
}

async function openBubble(art: BubbleArt) {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const track = new window.MediaStreamTrackGenerator!({ kind: "video" });
  const video = document.createElement("video");
  video.muted = true;
  video.playsInline = true;
  video.srcObject = new MediaStream([track]);
  bubble = { video, canvas, writer: track.writable.getWriter(), track };
  video.addEventListener("leavepictureinpicture", dropBubble);
  // The bubble's buttons pause the music; the picture itself keeps running.
  video.addEventListener("pause", () => bubble?.video === video && void video.play().catch(() => {}));
  const ready = new Promise<void>((resolve) => video.addEventListener("loadedmetadata", () => resolve(), { once: true }));
  paintBubble(art);
  await Promise.all([ready, video.play()]);
  await video.requestPictureInPicture();
  usePopOut.setState({ bubble: true });
}

/** Call from a click. */
export async function openPopOut(art: BubbleArt) {
  try {
    if (popOutKind() === "bubble") return await openBubble(art);
    const win = await window.documentPictureInPicture!.requestWindow({ width: 360, height: 148 });
    copyTheme(win.document);
    copyStyles(win.document);
    win.document.title = "Pepper";
    win.document.body.className = document.body.className;
    win.addEventListener("pagehide", () => usePopOut.setState({ win: null }), { once: true });
    usePopOut.setState({ win });
  } catch (e) {
    dropBubble();
    toast(`Couldn't open the floating player: ${(e as Error).message}`, "error");
  }
}

export function closePopOut() {
  usePopOut.getState().win?.close();
  usePopOut.setState({ win: null });
  if (bubble && document.pictureInPictureElement === bubble.video) void document.exitPictureInPicture().catch(() => {});
  else dropBubble();
}

import type { MetadataRoute } from "next";
import { CANVAS } from "@/lib/theme";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pepper",
    short_name: "Pepper",
    description: "Your music, everywhere.",
    start_url: "/",
    display: "standalone",
    background_color: CANVAS.pepper,
    theme_color: CANVAS.pepper,
    orientation: "portrait",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
      { src: "/icon-maskable.svg", sizes: "any", type: "image/svg+xml", purpose: "maskable" },
    ],
  };
}

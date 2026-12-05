import type { Metadata, Viewport } from "next";
import { Fragment_Mono, Funnel_Display, Funnel_Sans } from "next/font/google";
import { Providers } from "@/components/providers";
import { CANVAS } from "@/lib/theme";
import "./globals.css";

const display = Funnel_Display({
  variable: "--font-funnel-display",
  subsets: ["latin", "latin-ext"],
});
const text = Funnel_Sans({
  variable: "--font-funnel-sans",
  subsets: ["latin", "latin-ext"],
});
const mono = Fragment_Mono({
  variable: "--font-fragment-mono",
  subsets: ["latin", "latin-ext"],
  weight: "400",
});

export const metadata: Metadata = {
  title: { default: "Pepper", template: "%s · Pepper" },
  description: "Your music, everywhere. A self-hosted music player with smart recommendations.",
  applicationName: "Pepper",
  appleWebApp: { capable: true, title: "Pepper", statusBarStyle: "black-translucent" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  themeColor: CANVAS.pepper,
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${text.variable} ${mono.variable} h-full`} suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem('pepper.appMode')==='salt'){document.documentElement.classList.add('theme-salt');document.documentElement.setAttribute('data-theme','salt');}}catch(e){}`,
          }}
        />
      </head>
      <body className="h-full antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

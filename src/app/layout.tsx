import type { Metadata, Viewport } from "next";
import { Inter, Space_Grotesk, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  weight: ["500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  weight: ["500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "NST Twin Finder — Wrapped 2026",
  description:
    "Someone in your Newton School of Technology batch has your exact Wrapped code. Enter yours to reveal your twin and share your card.",
  openGraph: {
    title: "NST Twin Finder — Wrapped 2026",
    description:
      "Enter your Newton School of Technology Wrapped twin code and instantly find who shares it.",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#05060a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable} dark`}
    >
      <body className="min-h-screen bg-[#05060a] font-sans text-zinc-100 antialiased selection:bg-[#9ad4ff]/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}

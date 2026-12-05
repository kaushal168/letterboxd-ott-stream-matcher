import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f8fafc" },
    { media: "(prefers-color-scheme: dark)", color: "#030712" },
  ],
};

export const metadata: Metadata = {
  metadataBase: new URL("https://cinefind-ott.vercel.app"),
  applicationName: "CineFind",
  title: "CineFind | Where to Watch",
  description:
    "Instantly check global OTT streaming availability across India, USA, UK, Canada, Australia, and France for your Letterboxd lists, watchlists, and movie searches.",
  keywords: ["Letterboxd", "Streaming", "OTT", "Where to watch", "CineFind", "Movies", "Watchlist"],
  appleWebApp: {
    capable: true,
    title: "CineFind",
    statusBarStyle: "default",
  },
  openGraph: {
    title: "CineFind | Where to Watch",
    description: "Check where any Letterboxd list, watchlist, or film is streaming across 6 regions instantly.",
    url: "https://cinefind-ott.vercel.app",
    siteName: "CineFind",
    type: "website",
    images: [
      {
        url: "/og",
        width: 1200,
        height: 630,
        type: "image/png",
        alt: "CineFind — Where to Watch Your Letterboxd Watchlist",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "CineFind | Where to Watch",
    description: "Check where any Letterboxd list, watchlist, or film is streaming across 6 regions instantly.",
    images: ["/og"],
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
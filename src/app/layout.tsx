import "@fontsource-variable/inter";
import "@fontsource-variable/source-serif-4";
import "@fontsource/hind-siliguri/400.css";
import "@fontsource/hind-siliguri/600.css";
import "./globals.css";
import type { Metadata, Viewport } from "next";
import { ExploreBar } from "@/components/explore-bar";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: { default: "Promaan: no proof, no claim", template: "%s | Promaan" },
  description: "Promaan reads an RFP, grant call or tender, lists every requirement with its source line, and drafts answers only from your own evidence.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: [{ media: "(prefers-color-scheme: light)", color: "#F7F7F2" }, { media: "(prefers-color-scheme: dark)", color: "#10151C" }] };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" data-theme="light" data-lang="en" suppressHydrationWarning><body><Providers><div className="min-h-dvh">{children}</div><ExploreBar /></Providers></body></html>;
}

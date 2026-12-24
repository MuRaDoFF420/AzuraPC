import type { Metadata } from "next";
import "./globals.css";
import "./industrial.css";
import "./workbench.css";
import "./theme.css";

export const metadata: Metadata = {
  applicationName: "AzuraPC",
  icons: {
    icon: { url: "/brand/favicon.svg", type: "image/svg+xml", sizes: "any" },
    apple: { url: "/brand/oauth-120.png", type: "image/png", sizes: "120x120" },
  },
  title: "AzuraPC — Kompüterini düşün, özünə uyğun qur",
  description: "AzuraPC — komponent kataloqu, uyğunluq əsaslı PC yığımı və təsdiqlənmiş avadanlıq modelləri məkanı.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="az" data-theme="dark" suppressHydrationWarning data-scroll-behavior="smooth">
      <head>
        {/* Read the local preference before first paint, including on slow hydration. */}
        {/* eslint-disable-next-line @next/next/no-sync-scripts */}
        <script src="/theme.js" />
      </head>
      <body>{children}</body>
    </html>
  );
}

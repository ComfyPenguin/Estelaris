import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Manrope } from "next/font/google";
import localFont from "next/font/local";
import { normalizeCdnBaseUrl } from "@/lib/cdn";
import "./globals.css";

const estelarisDisplay = localFont({
  src: "./fonts/Estelaris-Display.woff2",
  weight: "400",
  style: "normal",
  variable: "--font-estelaris-display",
  display: "swap",
});

const manrope = Manrope({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-manrope",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

function resolveMetadataBase(): URL {
  const raw = process.env.PUBLIC_SITE_URL ?? "https://estelaris.space";
  try {
    return new URL(raw);
  } catch {
    return new URL("https://estelaris.space");
  }
}

function resolveCdnOrigin(): string {
  const raw = process.env.NEXT_PUBLIC_CDN_BASE_URL ?? "https://cdn.estelaris.space";
  try {
    return normalizeCdnBaseUrl(raw).origin;
  } catch {
    return "https://cdn.estelaris.space";
  }
}

export const viewport: Viewport = {
  themeColor: "#101114",
};

const SITE_DESCRIPTION =
  "Observatorio digital de astrofotografía de cielo profundo con exploración orbital en 3D WebGL, telemetría HUD y resolución astrométrica.";

export const metadata: Metadata = {
  metadataBase: resolveMetadataBase(),
  title: {
    default: "Estelaris — Observatorio de Astrofotografía",
    template: "%s · Estelaris",
  },
  description: SITE_DESCRIPTION,
  openGraph: {
    type: "website",
    locale: "es_ES",
    siteName: "Estelaris",
    title: "Estelaris — Observatorio de Astrofotografía",
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: "Estelaris — Observatorio de Astrofotografía",
    description: SITE_DESCRIPTION,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cdnOrigin = resolveCdnOrigin();

  return (
    <html
      lang="es"
      className={`dark ${estelarisDisplay.variable} ${manrope.variable} ${jetbrainsMono.variable}`}
    >
      <head>
        <link rel="preconnect" href={cdnOrigin} crossOrigin="" />
      </head>
      <body className="bg-background text-foreground min-h-screen antialiased">{children}</body>
    </html>
  );
}

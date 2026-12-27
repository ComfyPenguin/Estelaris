import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Estelaris — Observatorio de Astrofotografía",
    short_name: "Estelaris",
    description:
      "Observatorio digital de astrofotografía de cielo profundo con exploración orbital en 3D WebGL, telemetría HUD y resolución astrométrica.",
    start_url: "/",
    display: "standalone",
    background_color: "#101114",
    theme_color: "#101114",
    icons: [
      {
        src: "/icons/icon-192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        src: "/icons/icon-512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  };
}

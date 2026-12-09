import type { MetadataRoute } from "next";

// Installable web app (PWA). Icons are generated from public/icons.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Padel Games",
    short_name: "Padel",
    description: "Record padel matches, confirm results and follow rankings and MMR.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#eef3f2",
    theme_color: "#1f6f63",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

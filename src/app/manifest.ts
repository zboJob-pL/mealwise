import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Mealwise",
    short_name: "Mealwise",
    description: "Planowanie jadłospisu, przepisy i wspólna lista zakupów.",
    lang: "pl",
    start_url: "/",
    scope: "/",
    display: "standalone",
    // kolor ekranu startowego na Androidzie, taki sam jak obrazki startowe iPhone'a
    background_color: "#ff6a2b",
    theme_color: "#ff6a2b",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

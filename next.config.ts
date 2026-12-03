import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Aplikacja jest w całości zależna od zalogowanego użytkownika, więc renderujemy dynamicznie.
  cacheComponents: false,
  experimental: {
    // Odwiedzone i wstępnie pobrane zakładki są pokazywane od razu z pamięci przeglądarki (do 3 min).
    // Własne zmiany widać od razu (akcje serwerowe unieważniają tę pamięć), a zmiany domowników
    // po powrocie do aplikacji (BackgroundRefresh) albo po 3 minutach.
    staleTimes: { dynamic: 180, static: 180 },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: "*.supabase.co" }],
  },
  async headers() {
    return [
      {
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Service-Worker-Allowed", value: "/" },
        ],
      },
    ];
  },
};

export default nextConfig;

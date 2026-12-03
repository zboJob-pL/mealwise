export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  "";

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

export function siteUrl(fallbackOrigin?: string) {
  return (process.env.NEXT_PUBLIC_SITE_URL || fallbackOrigin || "http://localhost:3000").replace(/\/$/, "");
}

/**
 * Adres do linków dla innych osób (np. zaproszeń). Nigdy adres podglądu/wdrożenia z Vercela,
 * bo te są chronione logowaniem do Vercela: najpierw NEXT_PUBLIC_SITE_URL, potem domena
 * produkcyjna projektu (zmienna systemowa Vercela), na końcu bieżący adres.
 */
export function publicSiteUrl(fallbackOrigin: string) {
  const prod = process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL;
  return (process.env.NEXT_PUBLIC_SITE_URL || (prod ? `https://${prod}` : "") || fallbackOrigin).replace(/\/$/, "");
}

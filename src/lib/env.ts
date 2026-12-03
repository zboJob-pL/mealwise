export const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const supabaseKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  "";

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseKey);

/** Adres podglądu albo konkretnego wdrożenia Vercela (chroniony logowaniem do Vercela). */
function isVercelPreview(host: string) {
  return host.endsWith(".vercel.app") && (host.includes("-git-") || /-[a-z0-9]{9}-/.test(host));
}

/**
 * Adres do linków dla innych osób (np. zaproszeń): adres, pod którym aplikacja jest otwarta,
 * a gdy to chroniony adres podglądu Vercela, domena produkcyjna projektu (zmienna systemowa Vercela).
 */
export function publicSiteUrl(origin: string) {
  const prod = process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL;
  const host = new URL(origin).hostname;
  return (isVercelPreview(host) && prod ? `https://${prod}` : origin).replace(/\/$/, "");
}

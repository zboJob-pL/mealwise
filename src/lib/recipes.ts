import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";

export const PHOTO_BUCKET = "recipe-photos";

/** Podpisane adresy zdjęć (bucket jest prywatny). Zwraca mapę ścieżka → URL. */
export async function signedPhotoUrls(supabase: SupabaseClient, paths: (string | null)[]) {
  const unique = [...new Set(paths.filter((p): p is string => Boolean(p)))];
  if (unique.length === 0) return {} as Record<string, string>;
  const { data } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(unique, 60 * 60);
  const map: Record<string, string> = {};
  data?.forEach((d) => {
    if (d.path && d.signedUrl) map[d.path] = d.signedUrl;
  });
  return map;
}

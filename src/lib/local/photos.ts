"use client";
import { useEffect, useMemo, useState } from "react";
import { supabaseUrl } from "@/lib/env";
import { createClient } from "@/lib/supabase/client";

const BUCKET = "recipe-photos";
const TTL_MS = 50 * 60 * 1000;
const cache = new Map<string, { url: string; until: number }>();

/**
 * Adres bez ważnego podpisu: service worker trzyma zdjęcia po ścieżce, więc bez zasięgu
 * i tak poda wcześniej oglądane zdjęcie z pamięci telefonu.
 */
function offlineUrl(path: string) {
  return `${supabaseUrl}/storage/v1/object/sign/${BUCKET}/${path}?token=offline`;
}

/** Adresy zdjęć przepisów (ścieżka → URL), działające także offline dla obejrzanych wcześniej zdjęć. */
export function usePhotoUrls(paths: (string | null | undefined)[]) {
  const unique = useMemo(() => [...new Set(paths.filter((p): p is string => Boolean(p)))].sort(), [paths]);
  const key = unique.join("|");
  const [, setVersion] = useState(0);

  useEffect(() => {
    const missing = unique.filter((p) => (cache.get(p)?.until ?? 0) < Date.now());
    if (missing.length === 0 || (typeof navigator !== "undefined" && !navigator.onLine)) return;
    let cancelled = false;
    createClient()
      .storage.from(BUCKET)
      .createSignedUrls(missing, 60 * 60)
      .then(({ data }: { data: { path: string | null; signedUrl: string }[] | null }) => {
        data?.forEach((d) => {
          if (d.path && d.signedUrl) cache.set(d.path, { url: d.signedUrl, until: Date.now() + TTL_MS });
        });
        if (!cancelled) setVersion((v) => v + 1);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const map: Record<string, string> = {};
  for (const p of unique) map[p] = cache.get(p)?.url ?? offlineUrl(p);
  return map;
}

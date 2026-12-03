"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

const MIN_HIDDEN_MS = 30_000;

/**
 * Po powrocie do aplikacji (np. przełączenie z innej apki na iPhonie) odświeża dane w tle,
 * bez przeładowania strony, żeby było widać zmiany domowników.
 */
export function BackgroundRefresh() {
  const router = useRouter();
  useEffect(() => {
    let hiddenAt = 0;
    function onVisibility() {
      if (document.visibilityState === "hidden") hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > MIN_HIDDEN_MS) router.refresh();
    }
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [router]);
  return null;
}

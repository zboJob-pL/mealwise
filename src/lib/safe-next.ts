/** Pozwala tylko na względne ścieżki w obrębie aplikacji (ochrona przed open redirect). */
export function safeNext(next: string | null | undefined, fallback = "/") {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}

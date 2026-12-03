"use client";
import { useSyncExternalStore } from "react";

const noop = () => () => {};
const ID = /^\/przepisy\/([0-9a-f-]{36})(?:\/|$)/i;

/**
 * Bez internetu service worker może podać zapisaną stronę innego przepisu (ten sam wygląd, dane i tak
 * są z bazy w telefonie) i oznacza ją <meta name="mw-shell" content="id tamtego przepisu">.
 * Wtedy właściwe id jest w adresie dokumentu.
 */
function shellSnapshot() {
  const shell = document.querySelector<HTMLMetaElement>('meta[name="mw-shell"]')?.content ?? null;
  return shell ? `${shell}|${window.location.pathname}` : null;
}

export function useRecipeIdFromUrl(pageId: string) {
  const snap = useSyncExternalStore(noop, shellSnapshot, () => null);
  if (!snap) return pageId;
  const [shellId, path] = snap.split("|");
  // zwykłe przejście w aplikacji na inny przepis: liczy się id strony
  return pageId === shellId ? (path.match(ID)?.[1] ?? pageId) : pageId;
}

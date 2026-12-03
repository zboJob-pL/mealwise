"use client";
/**
 * Logowanie Google w aplikacji dodanej do ekranu iPhone'a.
 * iOS otwiera stronę Google w osobnym okienku Safari, które nie dzieli ciasteczek z aplikacją,
 * więc sesja z tego okienka nie trafiłaby do aplikacji. Aplikacja losuje jednorazowy identyfikator,
 * okienko po zalogowaniu zapisuje pod nim sesję na serwerze, a aplikacja ją odbiera.
 */
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { supabaseKey, supabaseUrl } from "@/lib/env";

const KEY = "mw-login-handoff";
const MAX_AGE_MS = 10 * 60 * 1000;

export type PendingHandoff = { id: string; next: string; at: number };

export function isStandalone() {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia("(display-mode: standalone)").matches;
}

export function readPendingHandoff(): PendingHandoff | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as PendingHandoff;
    if (!value.id || Date.now() - value.at > MAX_AGE_MS) {
      localStorage.removeItem(KEY);
      return null;
    }
    return value;
  } catch {
    return null;
  }
}

export function clearPendingHandoff() {
  try {
    localStorage.removeItem(KEY);
  } catch {}
}

function randomId() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Rozpoczyna logowanie Google, które kończy się w aplikacji, a nie w okienku Safari. */
export async function startStandaloneGoogleLogin(next: string) {
  const pending: PendingHandoff = { id: randomId(), next, at: Date.now() };
  localStorage.setItem(KEY, JSON.stringify(pending));
  // Przepływ "implicit": tokeny wracają w adresie, więc okienko nie potrzebuje danych z aplikacji (PKCE).
  const supabase = createSupabaseClient(supabaseUrl, supabaseKey, {
    auth: { flowType: "implicit", persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  // Ten sam adres co zwykłe logowanie, bo tylko on jest na liście dozwolonych adresów w Supabase.
  const redirectTo = `${window.location.origin}/auth/callback?h=${pending.id}&next=${encodeURIComponent(next)}`;
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error || !data.url) {
    clearPendingHandoff();
    throw error ?? new Error("Brak adresu logowania");
  }
  window.location.assign(data.url);
}

/** Próbuje odebrać sesję zapisaną przez okienko logowania. true = zalogowano. */
export async function claimHandoff(id: string) {
  const res = await fetch("/auth/przekazanie", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action: "claim", id }),
  });
  if (!res.ok) return false;
  const body = (await res.json()) as { ok?: boolean };
  return Boolean(body.ok);
}

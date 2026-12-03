"use client";
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { safeNext } from "@/lib/safe-next";
import { claimHandoff, clearPendingHandoff, readPendingHandoff } from "@/lib/pwa-login";

type State = "working" | "return" | "error";

export function HandoffFinish() {
  const [state, setState] = useState<State>("working");

  useEffect(() => {
    const url = new URL(window.location.href);
    const id = url.searchParams.get("h") ?? "";
    const target = safeNext(url.searchParams.get("next"));
    const hash = new URLSearchParams(window.location.hash.slice(1));
    const access_token = hash.get("access_token");
    const refresh_token = hash.get("refresh_token");
    // Tokeny nie powinny zostać w historii ani w adresie.
    history.replaceState(null, "", url.pathname);

    (async () => {
      if (!id || !access_token || !refresh_token) return setState("error");
      const res = await fetch("/auth/przekazanie", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "put", id, access_token, refresh_token }),
      }).catch(() => null);
      if (!res?.ok) return setState("error");

      // Jeśli to ta sama aplikacja, która zaczęła logowanie, kończymy od razu.
      if (readPendingHandoff()?.id === id && (await claimHandoff(id))) {
        clearPendingHandoff();
        window.location.replace(target);
        return;
      }
      setState("return");
    })();
  }, []);

  if (state === "working") {
    return (
      <p className="mt-8 flex items-center gap-2 text-muted">
        <Loader2 className="size-5 animate-spin" /> Kończę logowanie…
      </p>
    );
  }
  if (state === "error") {
    return (
      <div className="mt-8 space-y-3">
        <h1 className="text-2xl font-extrabold">Nie udało się zalogować</h1>
        <p className="text-muted">Wróć do aplikacji Mealwise i spróbuj jeszcze raz.</p>
      </div>
    );
  }
  return (
    <div className="mt-8 space-y-3">
      <h1 className="text-2xl font-extrabold">Zalogowano ✅</h1>
      <p className="text-muted">
        Wróć do aplikacji Mealwise: dotknij <strong className="text-fg">Gotowe</strong> u góry ekranu. Aplikacja zaloguje się
        sama.
      </p>
    </div>
  );
}

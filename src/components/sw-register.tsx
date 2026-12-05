"use client";
import { useEffect } from "react";

/** Przez tyle czasu od otwarcia strony nowa wersja może ją przeładować (później nie przerywamy pracy). */
const UPDATE_RELOAD_WINDOW_MS = 8_000;

export function ServiceWorkerRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" }).catch(() => {});

    // Ekrany startowe są pokazywane z pamięci telefonu, a świeża wersja pobiera się w tle.
    // Service worker daje znać, gdy zapisana strona jest nieaktualna.
    let touched = false;
    const onInput = () => {
      touched = true;
    };
    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; reason?: string } | null;
      if (data?.type !== "mw-page") return;
      // przekierowanie (np. sesja wygasła): zawsze pokaż to, co mówi serwer
      if (data.reason === "redirect") window.location.reload();
      // nowa wersja aplikacji: przeładuj tylko tuż po starcie, zanim użytkownik zacznie coś robić
      else if (data.reason === "update" && !touched && performance.now() < UPDATE_RELOAD_WINDOW_MS) window.location.reload();
    };
    window.addEventListener("pointerdown", onInput, { once: true });
    window.addEventListener("keydown", onInput, { once: true });
    navigator.serviceWorker.addEventListener("message", onMessage);
    // wiadomości wysłane przed załadowaniem tego kodu czekają w kolejce do tej chwili
    navigator.serviceWorker.startMessages();
    return () => {
      window.removeEventListener("pointerdown", onInput);
      window.removeEventListener("keydown", onInput);
      navigator.serviceWorker.removeEventListener("message", onMessage);
    };
  }, []);
  return null;
}

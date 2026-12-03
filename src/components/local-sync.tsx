"use client";
import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "next/navigation";
import { CloudOff } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { getSyncStatus, initLocal, scheduleSync, subscribeSync, syncNow, type SyncStatus } from "@/lib/local/sync";

const INTERVAL_MS = 30_000;
const SERVER_STATUS: SyncStatus = { state: "idle", ready: false, lastSync: null, pending: 0 };

export function useSyncStatus() {
  return useSyncExternalStore(subscribeSync, getSyncStatus, () => SERVER_STATUS);
}

/**
 * Synchronizacja lokalnej bazy w tle: przy starcie, co 30 s gdy aplikacja jest na ekranie,
 * po powrocie zasięgu lub do aplikacji i od razu, gdy domownik zmieni listę zakupów.
 */
export function LocalSync({ userId }: { userId: string }) {
  const status = useSyncStatus();
  const pathname = usePathname();

  // po przejściu na inny ekran (np. po zapisaniu przepisu na serwerze) pobierz świeże zmiany
  useEffect(() => {
    scheduleSync(0);
  }, [pathname]);

  useEffect(() => {
    let cancelled = false;
    initLocal(userId)
      .then(() => {
        if (!cancelled) void syncNow();
      })
      .catch((e) => console.warn("Mealwise: lokalna baza niedostępna", e));

    const onVisible = () => document.visibilityState === "visible" && scheduleSync(0);
    const onOnline = () => scheduleSync(0);
    const interval = setInterval(() => document.visibilityState === "visible" && scheduleSync(0), INTERVAL_MS);
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("online", onOnline);

    const supabase = createClient();
    const channel = supabase
      .channel("mealwise-sync")
      .on("postgres_changes", { event: "*", schema: "public", table: "shopping_items" }, () => scheduleSync(200))
      .subscribe();

    return () => {
      cancelled = true;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("online", onOnline);
      void supabase.removeChannel(channel);
    };
  }, [userId]);

  if (status.state !== "offline") return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-[max(env(safe-area-inset-top),0.5rem)] z-50 flex justify-center px-4">
      <p className="flex items-center gap-2 rounded-full bg-fg/90 px-3.5 py-1.5 text-xs font-semibold text-bg shadow-lg">
        <CloudOff className="size-3.5" />
        Offline
        {status.pending > 0 ? ` · ${status.pending} ${status.pending === 1 ? "zmiana czeka" : "zmian czeka"}` : ""}
      </p>
    </div>
  );
}

"use client";
import { useState, useTransition } from "react";
import { ChefHat, Loader2, RefreshCw } from "lucide-react";
import { generateShoppingList } from "@/app/actions/shopping";
import { syncNow } from "@/lib/local/sync";
import { Button } from "@/components/ui/button";

export function GenerateListButtons({ hasItems }: { hasItems: boolean }) {
  const [pending, start] = useTransition();
  const [which, setWhich] = useState<"plan" | "session" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  function run(scope: "plan" | "session") {
    setWhich(scope);
    setMsg(null);
    start(async () => {
      if (!navigator.onLine) {
        setMsg("Bez zasięgu nie da się teraz ułożyć listy. Dopisywanie i odhaczanie działa.");
        return;
      }
      const res = await generateShoppingList(scope);
      setMsg(res.error ?? null);
      await syncNow();
    });
  }

  return (
    <div className="mb-4 space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => run("session")} disabled={pending} variant={hasItems ? "secondary" : "primary"}>
          {pending && which === "session" ? <Loader2 className="size-4 animate-spin" /> : <ChefHat className="size-4" />}
          Na gotowanie
        </Button>
        <Button variant="secondary" onClick={() => run("plan")} disabled={pending}>
          {pending && which === "plan" ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
          Na cały plan
        </Button>
      </div>
      {msg ? <p className="text-sm text-danger">{msg}</p> : null}
    </div>
  );
}

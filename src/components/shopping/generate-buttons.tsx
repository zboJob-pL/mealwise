"use client";
import { useState, useTransition } from "react";
import { ChefHat, Loader2, RefreshCw } from "lucide-react";
import { generateShoppingListLocal, type ShoppingScope } from "@/lib/local/shopping";
import { Button } from "@/components/ui/button";

/** Lista z planu, układana w telefonie (także bez zasięgu). Potem odświeża się sama po zmianach planu. */
export function GenerateListButtons({ householdId, hasItems, scope }: { householdId: string; hasItems: boolean; scope: ShoppingScope | null }) {
  const [pending, start] = useTransition();
  const [which, setWhich] = useState<ShoppingScope | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  function run(next: ShoppingScope) {
    setWhich(next);
    setMsg(null);
    start(async () => {
      const res = await generateShoppingListLocal(householdId, next);
      setMsg(res.error ?? null);
    });
  }

  return (
    <div className="mb-4 space-y-2">
      <div className="grid grid-cols-2 gap-2">
        <Button onClick={() => run("session")} disabled={pending} variant={hasItems && scope !== "session" ? "secondary" : "primary"}>
          {pending && which === "session" ? <Loader2 className="size-4 animate-spin" /> : <ChefHat className="size-4" />}
          Na gotowanie
        </Button>
        <Button variant={scope === "plan" ? "primary" : "secondary"} onClick={() => run("plan")} disabled={pending}>
          {pending && which === "plan" ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
          Na cały plan
        </Button>
      </div>
      {msg ? <p className="text-sm text-danger">{msg}</p> : null}
      {scope && !msg ? (
        <p className="px-1 text-xs text-muted">
          {scope === "plan" ? "Lista na cały plan" : "Lista na najbliższe gotowanie"} odświeża się sama, gdy zmienisz plan, porcje albo dodatki.
          Odhaczenia i dopisane ręcznie rzeczy zostają.
        </p>
      ) : null}
    </div>
  );
}

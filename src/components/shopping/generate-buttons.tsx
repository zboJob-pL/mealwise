"use client";
import { useState, useTransition } from "react";
import { ChefHat, Loader2, RefreshCw } from "lucide-react";
import { generateShoppingList } from "@/app/actions/shopping";
import { Button } from "@/components/ui/button";

export function GenerateListButtons({ hasItems }: { hasItems: boolean }) {
  const [pending, start] = useTransition();
  const [which, setWhich] = useState<"plan" | "session" | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  function run(scope: "plan" | "session") {
    setWhich(scope);
    setMsg(null);
    start(async () => {
      const res = await generateShoppingList(scope);
      setMsg(res.error ?? null);
    });
  }

  return (
    <div className="mb-4 space-y-2">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => run("session")} disabled={pending} variant={hasItems ? "secondary" : "primary"}>
          {pending && which === "session" ? <Loader2 className="size-4 animate-spin" /> : <ChefHat className="size-4" />}
          Na najbliższe gotowanie
        </Button>
        <Button size="sm" variant="secondary" onClick={() => run("plan")} disabled={pending}>
          {pending && which === "plan" ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
          Na cały plan
        </Button>
      </div>
      {msg ? <p className="text-sm text-danger">{msg}</p> : null}
    </div>
  );
}

"use client";
import { useState, useTransition } from "react";
import { Link2, Loader2, Sparkles } from "lucide-react";
import { importRecipeFromUrl, type ImportDraft } from "@/app/actions/import";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/field";
import { RecipeForm } from "./recipe-form";

export function ImportFromUrl({ householdId, initialUrl }: { householdId: string; initialUrl: string }) {
  const [url, setUrl] = useState(initialUrl);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<ImportDraft | null>(null);
  const [round, setRound] = useState(0);
  const [pending, start] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    start(async () => {
      const res = await importRecipeFromUrl(url);
      if ("error" in res) {
        setError(res.error);
        return;
      }
      setDraft(res.draft);
      setRound((r) => r + 1);
    });
  }

  return (
    <div className="space-y-4">
      <Card className="p-4">
        <form onSubmit={submit} className="space-y-3">
          <label htmlFor="import-url" className="block text-sm font-medium text-muted">
            Wklej link do przepisu z dowolnej strony. AI odczyta składniki i kroki, a Ty sprawdzisz je przed zapisem.
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Link2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
              <Input
                id="import-url"
                type="url"
                inputMode="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                placeholder="https://…"
                required
                className="pl-9"
                disabled={pending}
              />
            </div>
            <Button type="submit" disabled={pending || !url.trim()}>
              {pending ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
              {pending ? "Czytam przepis…" : "Wczytaj"}
            </Button>
          </div>
          {pending ? <p className="text-xs text-muted">To zwykle trwa 10–30 sekund.</p> : null}
          {error ? <p className="text-sm text-danger">{error}</p> : null}
        </form>
      </Card>

      {draft ? (
        <>
          <div className="rounded-xl bg-accent-soft px-4 py-3 text-sm text-accent-strong">
            Sprawdź przepis i popraw, co trzeba. Zapisze się dopiero po kliknięciu „Zapisz przepis”.
            {draft.newIngredients.length > 0 ? (
              <span className="mt-1 block text-xs">
                Nowe produkty z wartościami od AI: {draft.newIngredients.join(", ")}.
              </span>
            ) : null}
          </div>
          <RecipeForm key={round} householdId={householdId} recipe={draft.recipe} ingredients={draft.ingredients} />
        </>
      ) : null}
    </div>
  );
}

"use client";
import { useLiveQuery } from "dexie-react-hooks";
import { localDb } from "@/lib/local/db";
import { rateRecipeLocal } from "@/lib/local/plan";
import { cn } from "@/lib/cn";
import { Card } from "@/components/ui/card";

const OPTIONS = [
  { value: 1, emoji: "😋", label: "Smakuje" },
  { value: 0, emoji: "🙂", label: "Może być" },
  { value: -1, emoji: "🙅", label: "Nie smakuje" },
] as const;

/** Ocena dania przez każdego domownika. Planer częściej proponuje lubiane, a rzadko nielubiane. */
export function RecipeRating({ recipeId, householdId, meId }: { recipeId: string; householdId: string; meId: string }) {
  const data = useLiveQuery(async () => {
    const db = localDb();
    const [members, ratings] = await Promise.all([
      db.t("household_members").where("household_id").equals(householdId).toArray(),
      db.t("recipe_ratings").where("recipe_id").equals(recipeId).toArray(),
    ]);
    const byMember = new Map(ratings.map((r) => [String(r.member_id), Number(r.rating)]));
    return members.map((m) => ({ id: String(m.id), name: String(m.display_name), rating: byMember.get(String(m.id)) ?? null }));
  }, [recipeId, householdId]);
  if (!data) return null;
  const mine = data.find((m) => m.id === meId)?.rating ?? null;
  const others = data.filter((m) => m.id !== meId);

  return (
    <Card className="p-4">
      <p className="mb-3 text-sm font-bold">Jak Ci smakuje?</p>
      <div className="grid grid-cols-3 gap-2">
        {OPTIONS.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={mine === o.value}
            onClick={() => void rateRecipeLocal(recipeId, meId, mine === o.value ? null : o.value)}
            className={cn(
              "flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-2xl border text-xs font-semibold transition active:scale-95",
              mine === o.value ? "border-accent bg-accent-soft text-accent-strong" : "border-border",
            )}
          >
            <span className="text-2xl leading-none">{o.emoji}</span>
            {o.label}
          </button>
        ))}
      </div>
      {others.length > 0 ? (
        <p className="mt-3 text-xs text-muted">
          {others
            .map((m) => `${m.name}: ${m.rating === null ? "bez oceny" : OPTIONS.find((o) => o.value === m.rating)!.label.toLowerCase()}`)
            .join(" · ")}
        </p>
      ) : null}
      <p className="mt-1 text-xs text-muted">Planer częściej proponuje dania, które smakują, a rzadko te, których ktoś nie lubi.</p>
    </Card>
  );
}

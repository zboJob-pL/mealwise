"use client";
import { useState } from "react";
import Link from "next/link";
import { useRecipeIdFromUrl } from "@/lib/use-recipe-id";
import { useLiveQuery } from "dexie-react-hooks";
import { Clock, ExternalLink, Loader2, Minus, Pencil, Plus, Refrigerator, Microwave } from "lucide-react";
import { localDb } from "@/lib/local/db";
import { usePhotoUrls } from "@/lib/local/photos";
import { mealTypeLabel } from "@/lib/meal-types";
import { formatAmount, unitFor } from "@/lib/units";
import type { Ingredient, Recipe, RecipeIngredientRow } from "@/lib/types";
import { PageHeader } from "@/components/page-header";
import { buttonClass } from "@/components/ui/button";
import { Card, Chip } from "@/components/ui/card";
import { useSyncStatus } from "@/components/local-sync";
import { MacroSummary } from "./macro-summary";
import { DeleteRecipeButton } from "./delete-recipe-button";
import { RecipeThumb } from "@/components/food/recipe-thumb";
import { RecipeRating } from "./recipe-rating";

async function loadLocalRecipe(id: string) {
  const db = localDb();
  const recipe = (await db.t("recipes").get(id)) as unknown as Recipe | undefined;
  if (!recipe) return { recipe: null, ingredients: [] as RecipeIngredientRow[] };
  const rows = await db.t("recipe_ingredients").where("recipe_id").equals(id).toArray();
  const ings = await db.t("ingredients").bulkGet(rows.map((r) => String(r.ingredient_id)));
  const ingredients = rows
    .map((r, i) => ({ ...(r as unknown as RecipeIngredientRow), ingredient: ings[i] as unknown as Ingredient }))
    .filter((r) => r.ingredient)
    .sort((a, b) => a.position - b.position);
  return { recipe, ingredients };
}

/** Przepis z lokalnej bazy w telefonie (do gotowania także bez zasięgu). */
export function RecipeDetailView({ id: fallbackId, householdId, meId }: { id: string; householdId: string; meId: string }) {
  // id z adresu: strona zapisana offline dla innego przepisu też pokaże właściwy
  const id = useRecipeIdFromUrl(fallbackId);
  const sync = useSyncStatus();
  const data = useLiveQuery(() => loadLocalRecipe(id), [id]);
  const photos = usePhotoUrls([data?.recipe?.photo_path]);
  const [chosen, setServings] = useState<number | null>(null);

  if (!data || !data.recipe) {
    return (
      <>
        <PageHeader title="Przepis" back={{ href: "/przepisy", label: "Przepisy" }} />
        {data && sync.ready ? (
          <p className="py-16 text-center text-muted">Nie ma takiego przepisu.</p>
        ) : (
          <div className="flex justify-center py-16 text-muted">
            <Loader2 className="size-6 animate-spin" />
          </div>
        )}
      </>
    );
  }

  const { recipe, ingredients } = data;
  const photoUrl = recipe.photo_path ? photos[recipe.photo_path] : undefined;
  const servings = chosen ?? recipe.servings;
  const scale = servings / recipe.servings;
  const host = recipe.source_url ? safeHost(recipe.source_url) : null;

  return (
    <>
      <PageHeader
        title={recipe.name}
        back={{ href: "/przepisy", label: "Przepisy" }}
        action={
          <Link href={`/przepisy/${id}/edytuj`} className={buttonClass("secondary", "sm")}>
            <Pencil className="size-4" />
            Edytuj
          </Link>
        }
      />

      <div className="grid gap-4 md:grid-cols-2 md:items-start">
        <div className="space-y-4">
          <RecipeThumb
            name={recipe.name}
            tags={recipe.tags}
            photoUrl={photoUrl}
            className="aspect-[16/10] w-full rounded-3xl shadow-soft"
            emojiClassName="text-8xl"
          />

          <div className="flex flex-wrap gap-1.5">
            <Chip>
              <Clock className="size-3.5" />
              {recipe.prep_minutes} min
            </Chip>
            {recipe.fits_container ? (
              <Chip className="bg-accent-soft text-accent-strong">
                <Microwave className="size-3.5" />
                do pracy
              </Chip>
            ) : null}
            <Chip>
              <Refrigerator className="size-3.5" />
              {recipe.shelf_life_days} {recipe.shelf_life_days === 1 ? "dzień" : "dni"} w lodówce
            </Chip>
            {recipe.meal_types.map((m) => (
              <Chip key={m}>{mealTypeLabel(m)}</Chip>
            ))}
            {recipe.tags.map((t) => (
              <Chip key={t}>#{t}</Chip>
            ))}
          </div>

          <Card className="p-4">
            <p className="mb-3 text-sm font-bold">Na porcję</p>
            <MacroSummary
              kcal={Number(recipe.kcal_per_serving)}
              protein={Number(recipe.protein_per_serving)}
              fat={Number(recipe.fat_per_serving)}
              carbs={Number(recipe.carbs_per_serving)}
            />
          </Card>

          <RecipeRating recipeId={recipe.id} householdId={householdId} meId={meId} />
        </div>

        <div className="space-y-4">
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-lg font-bold">Składniki</h2>
              <div className="flex items-center gap-1 rounded-full bg-surface-2 p-1">
                <button
                  type="button"
                  onClick={() => setServings(Math.max(1, servings - 1))}
                  className="flex size-9 items-center justify-center rounded-full bg-surface shadow-soft active:scale-95"
                  aria-label="Mniej porcji"
                >
                  <Minus className="size-4" />
                </button>
                <span className="min-w-16 text-center text-sm font-medium">{servings} porcji</span>
                <button
                  type="button"
                  onClick={() => setServings(Math.min(50, servings + 1))}
                  className="flex size-9 items-center justify-center rounded-full bg-surface shadow-soft active:scale-95"
                  aria-label="Więcej porcji"
                >
                  <Plus className="size-4" />
                </button>
              </div>
            </div>
            <ul className="divide-y divide-border">
              {ingredients.filter((ri) => !ri.serve_with).map((ri) => (
                <li key={ri.id} className="flex items-baseline justify-between gap-3 py-2.5">
                  <span>
                    {ri.ingredient.name}
                    {ri.note ? <span className="text-sm text-muted">, {ri.note}</span> : null}
                  </span>
                  <span className="shrink-0 font-medium tabular-nums">
                    {formatAmount(Number(ri.amount) * scale)} {unitFor(Number(ri.amount) * scale, ri.unit)}
                  </span>
                </li>
              ))}
            </ul>
            {ingredients.some((ri) => ri.serve_with) ? (
              <div className="mt-3 rounded-2xl bg-accent-soft/60 p-3">
                <p className="text-sm font-semibold">Podawaj z (do wyboru)</p>
                <p className="mt-0.5 text-sm text-muted">
                  {ingredients
                    .filter((ri) => ri.serve_with)
                    .map((ri) => `${ri.ingredient.name} ${formatAmount(Number(ri.amount) * scale)} ${unitFor(Number(ri.amount) * scale, ri.unit)}`)
                    .join(" albo ")}
                </p>
                <p className="mt-1 text-xs text-muted">Pierwszy jest domyślny. W planie zmienisz go jednym dotknięciem.</p>
              </div>
            ) : null}
          </Card>

          {recipe.steps.length > 0 ? (
            <Card className="p-4">
              <h2 className="mb-3 text-lg font-bold">Przygotowanie</h2>
              <ol className="space-y-3">
                {recipe.steps.map((s, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-bold text-accent-fg">
                      {i + 1}
                    </span>
                    <p className="leading-relaxed">{s}</p>
                  </li>
                ))}
              </ol>
            </Card>
          ) : null}

          {recipe.notes ? (
            <Card className="p-4">
              <h2 className="mb-1.5 font-semibold">Notatki</h2>
              <p className="whitespace-pre-line text-muted">{recipe.notes}</p>
            </Card>
          ) : null}

          <div className="flex items-center justify-between gap-3">
            {recipe.source_url && host ? (
              <a
                href={recipe.source_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-accent"
              >
                <ExternalLink className="size-4" />
                {host}
              </a>
            ) : (
              <span />
            )}
            <DeleteRecipeButton id={recipe.id} />
          </div>
        </div>
      </div>
    </>
  );
}

function safeHost(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.hostname.replace(/^www\./, "") : null;
  } catch {
    return null;
  }
}

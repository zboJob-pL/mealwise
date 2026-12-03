import Link from "next/link";
import { Clock, ExternalLink, Minus, Pencil, Plus, Refrigerator, Microwave, UtensilsCrossed } from "lucide-react";
import { requireHousehold } from "@/lib/session";
import { loadRecipe } from "@/lib/recipe-queries";
import { signedPhotoUrls } from "@/lib/recipes";
import { mealTypeLabel } from "@/lib/meal-types";
import { formatAmount } from "@/lib/units";
import { PageHeader } from "@/components/page-header";
import { buttonClass } from "@/components/ui/button";
import { Card, Chip } from "@/components/ui/card";
import { MacroSummary } from "@/components/recipes/macro-summary";
import { DeleteRecipeButton } from "@/components/recipes/delete-recipe-button";

export default async function RecipePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ porcje?: string }>;
}) {
  const [{ id }, { porcje }] = await Promise.all([params, searchParams]);
  const { supabase } = await requireHousehold();
  const { recipe, ingredients } = await loadRecipe(supabase, id);
  const photos = await signedPhotoUrls(supabase, [recipe.photo_path]);
  const photoUrl = recipe.photo_path ? photos[recipe.photo_path] : undefined;

  const servings = Math.min(50, Math.max(1, Number.parseInt(porcje ?? "", 10) || recipe.servings));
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
          <div className="relative aspect-[16/10] overflow-hidden rounded-2xl bg-surface-2">
            {photoUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={photoUrl} alt="" className="absolute inset-0 size-full object-cover" />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-accent-soft to-surface-2">
                <UtensilsCrossed className="size-10 text-accent/60" />
              </div>
            )}
          </div>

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
            <p className="mb-3 text-sm font-medium text-muted">Na porcję</p>
            <MacroSummary
              kcal={Number(recipe.kcal_per_serving)}
              protein={Number(recipe.protein_per_serving)}
              fat={Number(recipe.fat_per_serving)}
              carbs={Number(recipe.carbs_per_serving)}
            />
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="p-4">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="font-semibold">Składniki</h2>
              <div className="flex items-center gap-1 rounded-full bg-surface-2 p-1">
                <Link
                  href={`?porcje=${Math.max(1, servings - 1)}`}
                  scroll={false}
                  replace
                  className="flex size-7 items-center justify-center rounded-full hover:bg-surface"
                  aria-label="Mniej porcji"
                >
                  <Minus className="size-4" />
                </Link>
                <span className="min-w-16 text-center text-sm font-medium">{servings} porcji</span>
                <Link
                  href={`?porcje=${Math.min(50, servings + 1)}`}
                  scroll={false}
                  replace
                  className="flex size-7 items-center justify-center rounded-full hover:bg-surface"
                  aria-label="Więcej porcji"
                >
                  <Plus className="size-4" />
                </Link>
              </div>
            </div>
            <ul className="divide-y divide-border">
              {ingredients.map((ri) => (
                <li key={ri.id} className="flex items-baseline justify-between gap-3 py-2.5">
                  <span>
                    {ri.ingredient.name}
                    {ri.note ? <span className="text-sm text-muted">, {ri.note}</span> : null}
                  </span>
                  <span className="shrink-0 font-medium tabular-nums">
                    {formatAmount(Number(ri.amount) * scale)} {ri.unit}
                  </span>
                </li>
              ))}
            </ul>
          </Card>

          {recipe.steps.length > 0 ? (
            <Card className="p-4">
              <h2 className="mb-3 font-semibold">Przygotowanie</h2>
              <ol className="space-y-3">
                {recipe.steps.map((s, i) => (
                  <li key={i} className="flex gap-3">
                    <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent-soft text-xs font-bold text-accent-strong">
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

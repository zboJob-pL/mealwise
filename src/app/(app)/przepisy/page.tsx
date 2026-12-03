import Link from "next/link";
import { BookOpen, Link2, Plus } from "lucide-react";
import { requireHousehold } from "@/lib/session";
import { signedPhotoUrls } from "@/lib/recipes";
import type { Recipe } from "@/lib/types";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { buttonClass } from "@/components/ui/button";
import { RecipeCard } from "@/components/recipes/recipe-card";
import { RecipeFilters } from "@/components/recipes/recipe-filters";

export const metadata = { title: "Przepisy" };

const HIGH_PROTEIN_G = 30;

export default async function RecipesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; f?: string | string[] }>;
}) {
  const { supabase, household } = await requireHousehold();
  const { q = "", f } = await searchParams;
  const filters = new Set(Array.isArray(f) ? f : f ? [f] : []);

  let query = supabase
    .from("recipes")
    .select("*")
    .eq("household_id", household.id)
    .order("name");
  const term = q.trim();
  if (term) query = query.ilike("name", `%${term.replace(/[%_\\]/g, (c) => `\\${c}`)}%`);
  if (filters.has("praca")) query = query.eq("fits_container", true);
  if (filters.has("szybkie")) query = query.lte("prep_minutes", 20);
  if (filters.has("bialko")) query = query.gte("protein_per_serving", HIGH_PROTEIN_G);
  for (const meal of ["sniadanie", "obiad", "kolacja", "przekaska"]) {
    if (filters.has(meal)) query = query.contains("meal_types", [meal]);
  }

  const [{ data }, { count: total }] = await Promise.all([
    query,
    supabase.from("recipes").select("id", { count: "exact", head: true }).eq("household_id", household.id),
  ]);
  const recipes = (data ?? []) as Recipe[];
  // Import z linku pokazujemy tylko, gdy na serwerze jest klucz API Claude.
  const importEnabled = Boolean(process.env.ANTHROPIC_API_KEY);
  const photos = await signedPhotoUrls(supabase, recipes.map((r) => r.photo_path));

  return (
    <>
      <PageHeader
        title="Przepisy"
        subtitle={total ? `${total} w Twoim domu` : undefined}
        action={
          <>
            {importEnabled ? (
              <Link href="/przepisy/import" className={buttonClass("secondary", "sm")}>
                <Link2 className="size-4" />
                Z linku
              </Link>
            ) : null}
            <Link href="/przepisy/nowy" className={buttonClass("primary", "sm")}>
              <Plus className="size-4" />
              Dodaj
            </Link>
          </>
        }
      />

      {total === 0 ? (
        <EmptyState
          icon={BookOpen}
          title="Zacznij od kilku ulubionych dań"
          action={
            <Link href="/przepisy/nowy" className={buttonClass("primary")}>
              <Plus className="size-5" />
              Dodaj pierwszy przepis
            </Link>
          }
        >
          Z przepisów, które tu dodasz, aplikacja ułoży plan na tydzień i listę zakupów. Na dobry start wystarczy
          10 szybkich dań.
        </EmptyState>
      ) : (
        <>
          <RecipeFilters q={q} active={[...filters]} />
          {recipes.length === 0 ? (
            <p className="py-12 text-center text-muted">Nic nie pasuje do wybranych filtrów.</p>
          ) : (
            <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {recipes.map((r) => (
                <li key={r.id}>
                  <RecipeCard recipe={r} photoUrl={r.photo_path ? photos[r.photo_path] : undefined} />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </>
  );
}

"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { BookOpen, Loader2, Plus } from "lucide-react";
import { localDb } from "@/lib/local/db";
import { usePhotoUrls } from "@/lib/local/photos";
import type { Recipe } from "@/lib/types";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { buttonClass } from "@/components/ui/button";
import { useSyncStatus } from "@/components/local-sync";
import { RecipeCard } from "./recipe-card";
import { RecipeFilters } from "./recipe-filters";

const HIGH_PROTEIN_G = 30;

/** Lista przepisów z lokalnej bazy w telefonie (wyszukiwanie i filtry bez zapytań do serwera). */
export function RecipesView({ householdId }: { householdId: string }) {
  const params = useSearchParams();
  const q = params.get("q") ?? "";
  const filters = new Set(params.getAll("f"));
  const sync = useSyncStatus();
  const all = useLiveQuery(
    async () =>
      ((await localDb().t("recipes").where("household_id").equals(householdId).toArray()) as unknown as Recipe[]).sort(
        (a, b) => a.name.localeCompare(b.name, "pl"),
      ),
    [householdId],
  );
  const term = q.trim().toLowerCase();
  const recipes = (all ?? []).filter(
    (r) =>
      (!term || r.name.toLowerCase().includes(term)) &&
      (!filters.has("praca") || r.fits_container) &&
      (!filters.has("szybkie") || r.prep_minutes <= 20) &&
      (!filters.has("bialko") || Number(r.protein_per_serving) >= HIGH_PROTEIN_G) &&
      ["sniadanie", "obiad", "kolacja", "przekaska"].every((m) => !filters.has(m) || r.meal_types.includes(m)),
  );
  const photos = usePhotoUrls(recipes.map((r) => r.photo_path));
  const total = all?.length ?? 0;

  if (!all || (!sync.ready && total === 0)) {
    return (
      <>
        <PageHeader title="Przepisy" />
        <div className="flex justify-center py-16 text-muted">
          <Loader2 className="size-6 animate-spin" />
        </div>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Przepisy"
        subtitle={total ? `${total} w Twoim domu` : undefined}
        action={
          <Link href="/przepisy/nowy" className={buttonClass("primary", "sm")}>
            <Plus className="size-4" />
            Dodaj
          </Link>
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

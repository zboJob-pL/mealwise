"use client";
import { useRecipeIdFromUrl } from "@/lib/use-recipe-id";
import { useLiveQuery } from "dexie-react-hooks";
import { Loader2 } from "lucide-react";
import { loadRecipeForEdit } from "@/lib/local/recipes";
import { usePhotoUrls } from "@/lib/local/photos";
import { PageHeader } from "@/components/page-header";
import { useSyncStatus } from "@/components/local-sync";
import { RecipeForm } from "./recipe-form";

/** Edycja przepisu z lokalnej bazy (działa bez internetu). */
export function RecipeEditView({ id: fallbackId, householdId }: { id: string; householdId: string }) {
  // id z adresu: strona zapisana offline dla innego przepisu też pokaże właściwy
  const id = useRecipeIdFromUrl(fallbackId);
  const sync = useSyncStatus();
  const data = useLiveQuery(() => loadRecipeForEdit(id), [id]);
  const photos = usePhotoUrls([data?.recipe?.photo_path]);

  if (!data || !data.recipe) {
    return (
      <>
        <PageHeader title="Edycja przepisu" back={{ href: `/przepisy/${id}`, label: "Przepis" }} />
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

  return (
    <>
      <PageHeader title="Edycja przepisu" back={{ href: `/przepisy/${id}`, label: data.recipe.name }} />
      <RecipeForm
        key={`${id}:${data.recipe.photo_path && photos[data.recipe.photo_path] ? 1 : 0}`}
        householdId={householdId}
        recipe={data.recipe}
        ingredients={data.ingredients}
        photoUrl={data.recipe.photo_path ? (photos[data.recipe.photo_path] ?? null) : null}
      />
    </>
  );
}

import { requireHousehold } from "@/lib/session";
import { loadRecipe } from "@/lib/recipe-queries";
import { signedPhotoUrls } from "@/lib/recipes";
import { PageHeader } from "@/components/page-header";
import { RecipeForm } from "@/components/recipes/recipe-form";

export const metadata = { title: "Edycja przepisu" };

export default async function EditRecipePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, household } = await requireHousehold();
  const { recipe, ingredients } = await loadRecipe(supabase, id);
  const photos = await signedPhotoUrls(supabase, [recipe.photo_path]);

  return (
    <>
      <PageHeader title="Edycja przepisu" back={{ href: `/przepisy/${id}`, label: recipe.name }} />
      <RecipeForm
        householdId={household.id}
        recipe={recipe}
        ingredients={ingredients}
        photoUrl={recipe.photo_path ? photos[recipe.photo_path] : null}
      />
    </>
  );
}

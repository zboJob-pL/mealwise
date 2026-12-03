import { requireHousehold } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { RecipeForm } from "@/components/recipes/recipe-form";

export const metadata = { title: "Nowy przepis" };

export default async function NewRecipePage() {
  const { household } = await requireHousehold();
  return (
    <>
      <PageHeader title="Nowy przepis" back={{ href: "/przepisy", label: "Przepisy" }} />
      <RecipeForm householdId={household.id} />
    </>
  );
}

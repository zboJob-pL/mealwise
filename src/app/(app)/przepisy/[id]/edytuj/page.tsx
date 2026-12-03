import { notFound } from "next/navigation";
import { requireHousehold } from "@/lib/session";
import { RecipeEditView } from "@/components/recipes/recipe-edit-view";

export const metadata = { title: "Edycja przepisu" };

/** Przepis jest czytany z lokalnej bazy w telefonie, więc edycja działa też bez internetu. */
export default async function EditRecipePage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }, { household }] = await Promise.all([params, requireHousehold()]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  return <RecipeEditView id={id} householdId={household.id} />;
}

import { notFound } from "next/navigation";
import { requireHousehold } from "@/lib/session";
import { RecipeDetailView } from "@/components/recipes/recipe-detail-view";

/** Przepis jest czytany z lokalnej bazy w telefonie, więc serwer nie pobiera tu danych. */
export default async function RecipePage({ params }: { params: Promise<{ id: string }> }) {
  const [{ id }] = await Promise.all([params, requireHousehold()]);
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  return <RecipeDetailView id={id} />;
}

import { Suspense } from "react";
import { requireHousehold } from "@/lib/session";
import { RecipesView } from "@/components/recipes/recipes-view";

export const metadata = { title: "Przepisy" };

/** Przepisy są czytane z lokalnej bazy w telefonie, więc serwer nie pobiera tu danych. */
export default async function RecipesPage() {
  const { household } = await requireHousehold();
  return (
    <Suspense>
      <RecipesView householdId={household.id} />
    </Suspense>
  );
}

import { requireHousehold } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { ImportFromUrl } from "@/components/recipes/import-from-url";

export const metadata = { title: "Przepis z linku" };
// Pobranie strony i odczyt przez AI może potrwać do kilkudziesięciu sekund.
export const maxDuration = 120;

export default async function ImportRecipePage({ searchParams }: { searchParams: Promise<{ url?: string }> }) {
  const { household } = await requireHousehold();
  const { url } = await searchParams;
  return (
    <>
      <PageHeader title="Przepis z linku" back={{ href: "/przepisy", label: "Przepisy" }} />
      <ImportFromUrl householdId={household.id} initialUrl={url ?? ""} />
    </>
  );
}

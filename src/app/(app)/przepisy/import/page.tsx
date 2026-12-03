import Link from "next/link";
import { requireHousehold } from "@/lib/session";
import { buttonClass } from "@/components/ui/button";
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
      {process.env.ANTHROPIC_API_KEY ? (
        <ImportFromUrl householdId={household.id} initialUrl={url ?? ""} />
      ) : (
        <div className="space-y-4 py-8 text-center">
          <p className="text-muted">Import przepisów z linku jest wyłączony. Dodaj przepis ręcznie.</p>
          <Link href="/przepisy/nowy" className={buttonClass("primary")}>
            Dodaj przepis
          </Link>
        </div>
      )}
    </>
  );
}

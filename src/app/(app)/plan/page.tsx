import { requireHousehold } from "@/lib/session";
import { PlanView } from "@/components/plan/plan-view";

export const metadata = { title: "Plan" };

/** Plan jest czytany z lokalnej bazy w telefonie, więc serwer nie pobiera tu danych. */
export default async function PlanPage({ searchParams }: { searchParams: Promise<{ wstecz?: string }> }) {
  const [{ wstecz }, { household, member }] = await Promise.all([searchParams, requireHousehold()]);
  return <PlanView household={household} memberId={member.id} showPast={wstecz === "1"} />;
}

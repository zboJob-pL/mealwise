import { CalendarDays } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";

export const metadata = { title: "Plan" };

export default function PlanPage() {
  return (
    <>
      <PageHeader title="Plan" />
      <EmptyState icon={CalendarDays} title="Planner jest w budowie">
        Wkrótce ułożysz tu tydzień jednym przyciskiem: sesje gotowania co kilka dni, obiady do pracy i porcje dla
        każdego domownika.
      </EmptyState>
    </>
  );
}

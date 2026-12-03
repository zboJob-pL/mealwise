import { requireHousehold } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { MyProducts } from "@/components/food/my-products";
import { PlanHouseholdProvider } from "@/components/plan/plan-context";

export const metadata = { title: "Moje produkty" };

export default async function MyProductsPage() {
  const { household } = await requireHousehold();
  return (
    <>
      <PageHeader title="Moje produkty" back={{ href: "/ustawienia", label: "Ustawienia" }} />
      <PlanHouseholdProvider
        value={{
          id: household.id,
          cook_every_days: household.cook_every_days,
          max_prep_minutes: household.max_prep_minutes,
          snacks_per_day: household.snacks_per_day,
        }}
      >
        <MyProducts householdId={household.id} />
      </PlanHouseholdProvider>
    </>
  );
}

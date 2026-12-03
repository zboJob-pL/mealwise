import { requireHousehold } from "@/lib/session";
import { ShoppingList } from "@/components/shopping/shopping-list";

export const metadata = { title: "Lista zakupów" };

/** Dane listy są czytane z lokalnej bazy w telefonie (działa bez zasięgu), więc serwer nic tu nie pobiera. */
export default async function ShoppingListPage() {
  const { household, user } = await requireHousehold();
  return <ShoppingList householdId={household.id} userId={user.id} departmentOrder={household.department_order} />;
}

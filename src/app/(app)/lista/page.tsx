import { requireHousehold } from "@/lib/session";
import { formatDayPL } from "@/lib/dates";
import { PageHeader } from "@/components/page-header";
import { ShoppingList, type Item } from "@/components/shopping/shopping-list";
import { GenerateListButtons } from "@/components/shopping/generate-buttons";

export const metadata = { title: "Lista zakupów" };

export default async function ShoppingListPage() {
  const { supabase, household } = await requireHousehold();
  const { data: list } = await supabase
    .from("shopping_lists")
    .select("id, from_date, to_date")
    .eq("household_id", household.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const { data: items } = list
    ? await supabase
        .from("shopping_items")
        .select("id, name, quantity, department, checked, manual, ingredient_id, need, pantry, have")
        .eq("list_id", list.id)
    : { data: [] };

  const range =
    list?.from_date && list.to_date
      ? `Na ${formatDayPL(list.from_date, { day: "numeric", month: "short" })} – ${formatDayPL(list.to_date, { day: "numeric", month: "short" })}`
      : undefined;

  return (
    <>
      <PageHeader title="Lista zakupów" subtitle={range} />
      <GenerateListButtons hasItems={(items ?? []).length > 0} />
      <ShoppingList
        key={(items ?? []).map((i) => `${i.id}:${i.checked}:${i.quantity}:${i.pantry}:${i.have}`).join("|")}
        listId={list?.id ?? null}
        initialItems={(items ?? []) as Item[]}
        departmentOrder={household.department_order}
      />
    </>
  );
}

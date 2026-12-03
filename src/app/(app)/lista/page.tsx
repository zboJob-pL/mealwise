import { ShoppingCart } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";

export const metadata = { title: "Lista zakupów" };

export default function ShoppingListPage() {
  return (
    <>
      <PageHeader title="Lista zakupów" />
      <EmptyState icon={ShoppingCart} title="Lista zakupów jest w budowie">
        Lista ułoży się sama z planu, pogrupowana po działach sklepu, i będzie wspólna dla całego domu.
      </EmptyState>
    </>
  );
}

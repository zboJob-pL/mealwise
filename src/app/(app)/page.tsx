import { requireHousehold } from "@/lib/session";
import { TodayView } from "@/components/today-view";

export const metadata = { title: "Dziś" };

/** „Dziś” jest liczone z lokalnej bazy w telefonie, więc serwer nie pobiera tu danych. */
export default async function TodayPage() {
  const { household, member } = await requireHousehold();
  return <TodayView household={household} member={{ id: member.id, display_name: member.display_name }} />;
}

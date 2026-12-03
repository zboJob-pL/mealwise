import { notFound } from "next/navigation";
import { requireHousehold } from "@/lib/session";
import { loadMemberProfiles } from "@/lib/plan-data";
import { todayPL } from "@/lib/dates";
import { PageHeader } from "@/components/page-header";
import { ProfileForm } from "./profile-form";

export const metadata = { title: "Profil żywieniowy" };

export default async function MemberProfilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, household } = await requireHousehold();
  const member = (await loadMemberProfiles(supabase, household.id)).find((m) => m.id === id);
  if (!member) notFound();
  return (
    <>
      <PageHeader title={member.display_name} subtitle="Cele kcal i makro" back={{ href: "/ustawienia", label: "Ustawienia" }} />
      <ProfileForm member={member} today={todayPL()} />
    </>
  );
}

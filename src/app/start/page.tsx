import { redirect } from "next/navigation";
import { requireUser } from "@/lib/session";
import { Logo } from "@/components/logo";
import { CreateHouseholdForm } from "./create-household-form";

export const metadata = { title: "Twoje gospodarstwo" };

export default async function StartPage() {
  const { supabase, user } = await requireUser();

  const { data: member, error } = await supabase
    .from("household_members")
    .select("id")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw new Error(`Nie udało się sprawdzić gospodarstwa: ${error.message}`);
  if (member) redirect("/");

  // zaproszenie wystawione na e-mail tego konta: dołącz od razu, bez linku
  const { data: joined } = await supabase.rpc("join_invited_household");
  if (joined) redirect("/");

  const { data: profile } = await supabase.from("profiles").select("display_name").eq("id", user.id).maybeSingle();

  return (
    <main className="pt-safe pb-safe mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 py-10">
      <Logo className="size-12" />
      <h1 className="mt-5 text-2xl font-bold tracking-tight">Załóż gospodarstwo</h1>
      <p className="mt-2 text-muted">
        Gospodarstwo to wspólne miejsce na przepisy, plan posiłków i listę zakupów. Domowników zaprosisz w
        ustawieniach.
      </p>
      <CreateHouseholdForm defaultName={profile?.display_name ?? ""} />
      <p className="mt-8 text-sm text-muted">
        Masz dołączyć do domownika? Poproś go, żeby w Ustawieniach zaprosił Twój adres e-mail (ten z konta Google), i
        zaloguj się ponownie. Możesz też otworzyć link zaproszenia.
      </p>
    </main>
  );
}

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { requireHousehold } from "@/lib/session";
import { Logo } from "@/components/logo";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AddMemberForm, InviteForm } from "@/app/(app)/ustawienia/member-forms";

export const metadata = { title: "Zaproś domowników" };
export const dynamic = "force-dynamic";

/** Drugi krok po założeniu gospodarstwa: od razu można zaprosić domowników. */
export default async function InviteStepPage() {
  const { household } = await requireHousehold();
  return (
    <main className="pt-safe pb-safe mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 py-10">
      <Logo className="size-12" />
      <h1 className="mt-5 text-2xl font-bold tracking-tight">Zaproś domowników</h1>
      <p className="mt-2 text-muted">
        Gospodarstwo „{household.name}” gotowe. Wyślij domownikom link, a zobaczą te same przepisy, plan i listę
        zakupów. Możesz to zrobić też później w Ustawieniach.
      </p>
      <Card className="mt-6 space-y-5 p-4">
        <InviteForm />
        <div className="h-px bg-border" />
        <AddMemberForm />
      </Card>
      <Link href="/" className={buttonClass("primary", "lg", "mt-6 w-full")}>
        Przejdź do aplikacji
        <ArrowRight className="size-5" />
      </Link>
    </main>
  );
}

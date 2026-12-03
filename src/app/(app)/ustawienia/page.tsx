import Link from "next/link";
import { ChevronRight, Trash2 } from "lucide-react";
import { deleteInvite, removeMember } from "@/app/actions/household";
import { requireHousehold } from "@/lib/session";
import { LogoutButton } from "@/components/logout-button";
import { PageHeader } from "@/components/page-header";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { HouseholdSettingsForm } from "./household-form";
import { AddMemberForm, InviteForm, InviteLinkButton } from "./member-forms";
import { ThemePicker } from "./theme-picker";

export const metadata = { title: "Ustawienia" };

export default async function SettingsPage() {
  const { supabase, user, member: me, household } = await requireHousehold();
  const [{ data: members }, { data: invites }] = await Promise.all([
    supabase
      .from("household_members")
      .select("id, user_id, display_name, role, weight_kg, kcal_override")
      .eq("household_id", household.id)
      .order("created_at"),
    supabase
      .from("invites")
      .select("id, email, token, expires_at")
      .eq("household_id", household.id)
      .is("accepted_at", null)
      .gt("expires_at", new Date().toISOString())
      .order("created_at", { ascending: false }),
  ]);

  const isOwner = me.role === "owner";

  return (
    <>
      <PageHeader title="Ustawienia" back={{ href: "/", label: "Dziś" }} />

      <div className="space-y-8">
        <section className="space-y-3">
          <h2 className="px-1 text-sm font-semibold uppercase tracking-wide text-muted">Gospodarstwo</h2>
          <Card className="p-4">
            <HouseholdSettingsForm household={household} />
          </Card>
        </section>

        <section className="space-y-3">
          <h2 className="px-1 text-sm font-semibold uppercase tracking-wide text-muted">Domownicy</h2>
          <Card className="divide-y divide-border">
            {members?.map((m) => (
              <div key={m.id} className="flex items-center gap-3 px-4 py-3">
                <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-accent-soft font-semibold text-accent-strong">
                  {m.display_name.slice(0, 1).toUpperCase()}
                </div>
                <Link href={`/ustawienia/domownik/${m.id}`} className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {m.display_name}
                    {m.user_id === user.id ? <span className="text-muted"> (Ty)</span> : null}
                  </p>
                  <p className="text-xs text-muted">
                    {m.kcal_override || m.weight_kg ? "Cele kcal ustawione" : "Ustaw cele kcal i makro"} ·{" "}
                    {m.user_id ? (m.role === "owner" ? "właściciel" : "ma konto") : "bez konta"}
                  </p>
                </Link>
                {m.user_id !== user.id && (isOwner || !m.user_id) ? (
                  <form action={removeMember}>
                    <input type="hidden" name="id" value={m.id} />
                    <Button variant="ghost" size="icon" aria-label={`Usuń ${m.display_name}`}>
                      <Trash2 className="size-4 text-muted" />
                    </Button>
                  </form>
                ) : null}
              </div>
            ))}
          </Card>
          <Card className="space-y-5 p-4">
            <InviteForm />
            <div className="h-px bg-border" />
            <AddMemberForm />
          </Card>
          {invites && invites.length > 0 ? (
            <Card className="divide-y divide-border">
              <p className="px-4 py-2.5 text-xs font-medium text-muted">Oczekujące zaproszenia</p>
              {invites.map((inv) => (
                <div key={inv.id} className="flex items-center gap-2 px-4 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{inv.email ?? "Link do udostępnienia"}</p>
                    <p className="text-xs text-muted">
                      ważne do {new Date(inv.expires_at).toLocaleDateString("pl-PL", { day: "numeric", month: "long" })}
                    </p>
                  </div>
                  <InviteLinkButton token={inv.token} email={inv.email} />
                  <form action={deleteInvite}>
                    <input type="hidden" name="id" value={inv.id} />
                    <Button variant="ghost" size="icon" aria-label="Anuluj zaproszenie">
                      <Trash2 className="size-4 text-muted" />
                    </Button>
                  </form>
                </div>
              ))}
            </Card>
          ) : null}
        </section>

        <section className="space-y-3">
          <h2 className="px-1 text-sm font-semibold uppercase tracking-wide text-muted">Jedzenie</h2>
          <Link href="/ustawienia/produkty" className="block">
            <Card className="flex items-center justify-between gap-3 p-4 active:bg-surface-2">
              <span className="min-w-0">
                <span className="block font-medium">Moje produkty</span>
                <span className="block text-xs text-muted">Batony, jogurty i inne własne produkty: wartości, przekąski, opakowania</span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-muted" />
            </Card>
          </Link>
        </section>

        <section className="space-y-3">
          <h2 className="px-1 text-sm font-semibold uppercase tracking-wide text-muted">Wygląd</h2>
          <Card className="space-y-2 p-4">
            <ThemePicker />
            <p className="px-1 text-xs text-muted">Systemowy zmienia się razem z ustawieniem iPhone’a. Wybór zapisuje się na tym urządzeniu.</p>
          </Card>
        </section>

        <section className="space-y-3">
          <h2 className="px-1 text-sm font-semibold uppercase tracking-wide text-muted">Konto</h2>
          <Card className="flex items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <p className="truncate font-medium">{user.email}</p>
              <p className="text-xs text-muted">
                {loginMethod(user)}
              </p>
            </div>
            <LogoutButton />
          </Card>
        </section>
      </div>
    </>
  );
}

/** Jak osoba się loguje: konto mogło powstać z linku e-mail, a potem dostać Google (providers ma oba). */
function loginMethod(user: { app_metadata?: { provider?: string; providers?: string[] }; identities?: { provider: string }[] | null }) {
  const providers = new Set([
    ...(user.app_metadata?.providers ?? []),
    ...(user.app_metadata?.provider ? [user.app_metadata.provider] : []),
    ...(user.identities ?? []).map((i) => i.provider),
  ]);
  if (providers.has("google")) return providers.has("email") ? "Logowanie przez Google (albo linkiem e-mail)" : "Logowanie przez Google";
  return "Logowanie linkiem e-mail";
}

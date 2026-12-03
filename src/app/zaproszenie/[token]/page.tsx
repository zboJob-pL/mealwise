import Link from "next/link";
import { Logo } from "@/components/logo";
import { buttonClass } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { AcceptInviteForm } from "./accept-form";

export const metadata = { title: "Zaproszenie" };

export default async function InvitePage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const supabase = await createClient();
  const [{ data: preview }, { data: auth }] = await Promise.all([
    supabase.rpc("invite_preview", { p_token: token }).maybeSingle<{
      household_name: string;
      inviter_name: string | null;
      status: "valid" | "expired" | "used";
    }>(),
    supabase.auth.getUser(),
  ]);

  let body: React.ReactNode;
  if (!preview) {
    body = <p className="text-muted">Nie znaleźliśmy tego zaproszenia. Poproś domownika o nowy link.</p>;
  } else if (preview.status !== "valid") {
    body = (
      <p className="text-muted">
        {preview.status === "expired" ? "To zaproszenie wygasło." : "To zaproszenie zostało już użyte."} Poproś
        domownika o nowy link.
      </p>
    );
  } else if (!auth.user) {
    body = (
      <Link href={`/logowanie?next=${encodeURIComponent(`/zaproszenie/${token}`)}`} className={buttonClass("primary", "lg", "w-full")}>
        Zaloguj się, aby dołączyć
      </Link>
    );
  } else {
    const [{ data: member }, { data: profile }] = await Promise.all([
      supabase.from("household_members").select("id").eq("user_id", auth.user.id).maybeSingle(),
      supabase.from("profiles").select("display_name").eq("id", auth.user.id).maybeSingle(),
    ]);
    body = member ? (
      <div className="space-y-4">
        <p className="text-muted">
          Należysz już do gospodarstwa. W tej wersji konto może należeć tylko do jednego gospodarstwa.
        </p>
        <Link href="/" className={buttonClass("secondary", "md", "w-full")}>
          Przejdź do aplikacji
        </Link>
      </div>
    ) : (
      <AcceptInviteForm token={token} defaultName={profile?.display_name ?? ""} />
    );
  }

  return (
    <main className="pt-safe pb-safe mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 py-10">
      <Logo className="size-12" />
      <h1 className="mt-5 text-2xl font-bold tracking-tight">
        {preview ? `Dołącz do „${preview.household_name}”` : "Zaproszenie"}
      </h1>
      {preview?.inviter_name ? (
        <p className="mt-2 text-muted">{preview.inviter_name} zaprasza Cię do wspólnego planowania posiłków.</p>
      ) : null}
      <div className="mt-8">{body}</div>
    </main>
  );
}

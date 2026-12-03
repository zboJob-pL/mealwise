import { redirect } from "next/navigation";
import { isSupabaseConfigured } from "@/lib/env";
import { safeNext } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase/server";
import { Logo } from "@/components/logo";
import { SetupNotice } from "@/components/setup-notice";
import { LoginForm } from "./login-form";

export const metadata = { title: "Logowanie" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; blad?: string }>;
}) {
  const { next, blad } = await searchParams;
  const nextPath = safeNext(next);

  if (isSupabaseConfigured) {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (data.user) redirect(nextPath);
  }

  return (
    <main className="pt-safe pb-safe mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 py-10">
      <div className="mb-10 flex flex-col items-center text-center">
        <Logo className="size-16" />
        <h1 className="mt-5 text-3xl font-bold tracking-tight">Mealwise</h1>
        <p className="mt-2 text-muted">Tydzień posiłków zaplanowany w 5 minut, lista zakupów gotowa sama.</p>
      </div>
      {isSupabaseConfigured ? (
        <LoginForm next={nextPath} linkError={blad === "link"} />
      ) : (
        <SetupNotice />
      )}
    </main>
  );
}

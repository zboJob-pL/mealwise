import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Household, Member } from "@/lib/types";

export type SessionUser = { id: string; email: string | null; app_metadata: { provider?: string; providers?: string[] } };

/**
 * Zalogowany użytkownik albo przekierowanie do logowania.
 * getClaims sprawdza podpis tokenu lokalnie (klucze asymetryczne), bez dodatkowego zapytania do Supabase
 * przy każdym kliknięciu, w przeciwieństwie do getUser.
 */
export const requireUser = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/logowanie");
  const user: SessionUser = {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    app_metadata: (claims.app_metadata ?? {}) as SessionUser["app_metadata"],
  };
  return { supabase, user };
});

/** Użytkownik + jego gospodarstwo albo przekierowanie do zakładania gospodarstwa. */
export const requireHousehold = cache(async () => {
  const { supabase, user } = await requireUser();
  const { data: member, error } = await supabase
    .from("household_members")
    .select("id, household_id, user_id, display_name, role, household:households(*)")
    .eq("user_id", user.id)
    .maybeSingle();

  // Błąd bazy to nie to samo co brak gospodarstwa: bez tego /start i / przekierowywałyby się w kółko.
  if (error) throw new Error(`Nie udało się wczytać gospodarstwa: ${error.message}`);
  if (!member) redirect("/start");

  const { household, ...rest } = member as unknown as Member & { household: Household };
  return { supabase, user, member: rest as Member, household };
});

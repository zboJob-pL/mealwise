"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { requireHousehold, requireUser } from "@/lib/session";

export type ActionState = { error?: string; ok?: boolean } | undefined;

const nameSchema = z.string().trim().min(1, "Wpisz nazwę").max(80);
const personSchema = z.string().trim().min(1, "Wpisz imię").max(60);

export async function createHousehold(_: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireUser();
  const parsed = z
    .object({ name: nameSchema, displayName: personSchema })
    .safeParse({ name: formData.get("name"), displayName: formData.get("displayName") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { error } = await supabase.rpc("create_household", {
    p_name: parsed.data.name,
    p_display_name: parsed.data.displayName,
  });
  if (error) return { error: error.message };
  redirect("/start/zapros");
}

export async function acceptInvite(_: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireUser();
  const parsed = z
    .object({ token: z.string().min(10), displayName: personSchema })
    .safeParse({ token: formData.get("token"), displayName: formData.get("displayName") });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { error } = await supabase.rpc("accept_invite", {
    p_token: parsed.data.token,
    p_display_name: parsed.data.displayName,
  });
  if (error) return { error: error.message };
  redirect("/");
}

export async function updateHousehold(_: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, household } = await requireHousehold();
  const parsed = z
    .object({
      name: nameSchema,
      cookEveryDays: z.coerce.number().int().min(1).max(7),
      maxPrepMinutes: z.coerce.number().int().min(5).max(240),
      snacksPerDay: z.coerce.number().int().min(0).max(3),
    })
    .safeParse({
      name: formData.get("name"),
      cookEveryDays: formData.get("cookEveryDays"),
      maxPrepMinutes: formData.get("maxPrepMinutes"),
      snacksPerDay: formData.get("snacksPerDay") ?? 1,
    });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const { error } = await supabase
    .from("households")
    .update({
      name: parsed.data.name,
      cook_every_days: parsed.data.cookEveryDays,
      max_prep_minutes: parsed.data.maxPrepMinutes,
      snacks_per_day: parsed.data.snacksPerDay,
    })
    .eq("id", household.id);
  if (error) return { error: "Nie udało się zapisać ustawień." };
  revalidatePath("/ustawienia");
  revalidatePath("/plan");
  revalidatePath("/");
  return { ok: true };
}

export async function createInvite(_: ActionState, formData: FormData): Promise<ActionState & { token?: string; email?: string | null }> {
  const { supabase, household } = await requireHousehold();
  const email = String(formData.get("email") ?? "").trim() || null;
  if (email && !z.email().safeParse(email).success) return { error: "Nieprawidłowy adres e-mail" };

  const { data, error } = await supabase
    .from("invites")
    .insert({ household_id: household.id, email })
    .select("token")
    .single();
  if (error || !data) return { error: "Nie udało się utworzyć zaproszenia." };
  revalidatePath("/ustawienia");
  return { ok: true, token: data.token, email };
}

export async function deleteInvite(formData: FormData) {
  const { supabase } = await requireHousehold();
  await supabase.from("invites").delete().eq("id", String(formData.get("id")));
  revalidatePath("/ustawienia");
}

export async function addMemberWithoutAccount(_: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase, household } = await requireHousehold();
  const parsed = personSchema.safeParse(formData.get("displayName"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { error } = await supabase
    .from("household_members")
    .insert({ household_id: household.id, display_name: parsed.data });
  if (error) return { error: "Nie udało się dodać domownika." };
  revalidatePath("/ustawienia");
  return { ok: true };
}

export async function removeMember(formData: FormData) {
  const { supabase } = await requireHousehold();
  await supabase.from("household_members").delete().eq("id", String(formData.get("id")));
  revalidatePath("/ustawienia");
}

export async function renameMember(_: ActionState, formData: FormData): Promise<ActionState> {
  const { supabase } = await requireHousehold();
  const parsed = personSchema.safeParse(formData.get("displayName"));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { error } = await supabase
    .from("household_members")
    .update({ display_name: parsed.data })
    .eq("id", String(formData.get("id")));
  if (error) return { error: "Nie udało się zapisać." };
  revalidatePath("/ustawienia");
  return { ok: true };
}

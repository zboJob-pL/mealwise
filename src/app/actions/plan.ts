"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { addDays, diffDays, todayPL } from "@/lib/dates";
import { MAX_PLAN_DAYS, generatePlan, suggestAlternatives, type PlanEntry, type PlanSlot } from "@/lib/planner";
import { loadEntriesBetween, loadHistory, loadPlannerRecipes } from "@/lib/plan-data";
import { requireHousehold } from "@/lib/session";

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

function revalidate() {
  revalidatePath("/plan");
  revalidatePath("/");
}


/**
 * Układa plan od wybranego dnia na wybraną liczbę dni (np. od czwartku na 3, 5 albo 7 dni).
 * Zablokowane dni zostają, reszta dni w zakresie jest układana od nowa.
 */
export async function generatePlanRange(
  startDate: string,
  days: number,
): Promise<{ error?: string; warnings?: string[] }> {
  const { supabase, household } = await requireHousehold();
  const parsed = z
    .object({ start: dateSchema, days: z.number().int().min(1).max(MAX_PLAN_DAYS) })
    .safeParse({ start: startDate, days });
  if (!parsed.success) return { error: `Plan może mieć od 1 do ${MAX_PLAN_DAYS} dni.` };
  const today = todayPL();
  const from = parsed.data.start < today ? today : parsed.data.start;
  const to = addDays(parsed.data.start, parsed.data.days - 1);
  if (to < today) return { error: "Nie można układać planu na miniony czas." };

  const [recipes, history, lockedRows] = await Promise.all([
    loadPlannerRecipes(supabase, household.id),
    loadHistory(supabase, household.id, from),
    loadEntriesBetween(supabase, household.id, from, to).then((rows) => rows.filter((r) => r.locked)),
  ]);

  const locked: PlanEntry[] = lockedRows
    .filter((e) => e.recipe_id && e.slot !== "przekaska")
    .map((e) => ({
      date: e.date,
      slot: e.slot as PlanSlot,
      recipeId: e.recipe_id!,
      cookDate: e.session?.cook_date ?? null,
    }));

  const seed = Math.floor(Math.random() * 2 ** 31);
  const result = generatePlan({
    startDate: from,
    days: diffDays(to, from) + 1,
    cookEveryDays: household.cook_every_days,
    maxPrepMinutes: household.max_prep_minutes,
    recipes,
    history,
    locked,
    seed,
  });

  const lockedKeys = new Set(locked.map((e) => `${e.date}|${e.slot}`));
  const { error } = await supabase.rpc("plan_range", {
    p_household: household.id,
    p_from: from,
    p_to: to,
    p_seed: seed,
    p_sessions: result.sessions.map((d) => ({ cook_date: d })),
    p_entries: result.entries
      .filter((e) => !lockedKeys.has(`${e.date}|${e.slot}`))
      .map((e) => ({ date: e.date, slot: e.slot, recipe_id: e.recipeId, cook_date: e.cookDate })),
  });
  if (error) return { error: "Nie udało się zapisać planu." };

  revalidate();
  return { warnings: result.warnings };
}

/** Wpisy, które zamieniamy razem: to samo danie z tej samej sesji (obiad/kolacja) albo pojedyncze śniadanie. */
async function entryGroup(entryId: string) {
  const { supabase, household } = await requireHousehold();
  const { data: entry } = await supabase
    .from("meal_plan_entries")
    .select("id, plan_id, date, slot, recipe_id, session_id, session:cooking_sessions(cook_date)")
    .eq("id", entryId)
    .maybeSingle();
  if (!entry) return null;
  let group = [{ id: entry.id, date: entry.date }];
  if (entry.session_id && entry.recipe_id) {
    const { data } = await supabase
      .from("meal_plan_entries")
      .select("id, date")
      .eq("session_id", entry.session_id)
      .eq("slot", entry.slot)
      .eq("recipe_id", entry.recipe_id);
    group = data ?? group;
  }
  const cookDate = (entry.session as unknown as { cook_date: string } | null)?.cook_date ?? null;
  return { supabase, household, entry, group, cookDate };
}

export async function getAlternatives(entryId: string) {
  const ctx = await entryGroup(z.uuid().parse(entryId));
  if (!ctx) return { suggestions: [], all: [] };
  const { supabase, household, entry, group, cookDate } = ctx;
  const recipes = await loadPlannerRecipes(supabase, household.id);
  const { data: planEntries } = await supabase.from("meal_plan_entries").select("recipe_id").eq("plan_id", entry.plan_id);
  const params = {
    recipes,
    slot: entry.slot as PlanSlot,
    dates: group.map((g) => g.date),
    cookDate,
    exclude: entry.recipe_id ? [entry.recipe_id] : [],
    planRecipeIds: (planEntries ?? []).map((e) => e.recipe_id).filter(Boolean) as string[],
    maxPrepMinutes: household.max_prep_minutes,
  };
  const suggestions = suggestAlternatives(params);
  const all = suggestAlternatives({ ...params, n: 200 });
  return {
    days: group.length,
    suggestions: suggestions.map((r) => ({ id: r.id, name: r.name, prepMinutes: r.prepMinutes })),
    all: all.map((r) => ({ id: r.id, name: r.name })).sort((a, b) => a.name.localeCompare(b.name, "pl")),
  };
}

export async function swapEntry(entryId: string, recipeId: string): Promise<{ error?: string }> {
  const ctx = await entryGroup(z.uuid().parse(entryId));
  if (!ctx) return { error: "Nie znaleziono posiłku." };
  const { error } = await ctx.supabase
    .from("meal_plan_entries")
    .update({ recipe_id: z.uuid().parse(recipeId) })
    .in(
      "id",
      ctx.group.map((g) => g.id),
    );
  if (error) return { error: "Nie udało się zamienić dania." };
  revalidate();
  return {};
}

export async function setDayLocked(date: string, locked: boolean) {
  const { supabase, household } = await requireHousehold();
  const { data: plans } = await supabase.from("meal_plans").select("id").eq("household_id", household.id);
  await supabase
    .from("meal_plan_entries")
    .update({ locked })
    .in("plan_id", (plans ?? []).map((p) => p.id))
    .eq("date", dateSchema.parse(date));
  revalidate();
}

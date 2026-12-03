import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays } from "@/lib/dates";
import type { PlannerRecipe, PlanSlot } from "@/lib/planner";

export type PlanEntryRow = {
  id: string;
  date: string;
  slot: PlanSlot | "przekaska";
  locked: boolean;
  recipe_id: string | null;
  session: { cook_date: string } | null;
  recipe: { id: string; name: string; kcal_per_serving: number; protein_per_serving: number; prep_minutes: number; fits_container: boolean } | null;
};

export type WeekPlan = { id: string; start_date: string; end_date: string; entries: PlanEntryRow[] } | null;

export async function loadPlannerRecipes(supabase: SupabaseClient, householdId: string): Promise<PlannerRecipe[]> {
  const { data } = await supabase
    .from("recipes")
    .select("id, name, fits_container, shelf_life_days, prep_minutes, meal_types, recipe_ingredients(ingredient_id)")
    .eq("household_id", householdId);
  return (data ?? []).map((r) => ({
    id: r.id,
    name: r.name,
    fitsContainer: r.fits_container,
    shelfLifeDays: r.shelf_life_days,
    prepMinutes: r.prep_minutes,
    mealTypes: r.meal_types,
    ingredientIds: (r.recipe_ingredients ?? []).map((ri: { ingredient_id: string }) => ri.ingredient_id),
  }));
}

export async function loadWeekPlan(supabase: SupabaseClient, householdId: string, monday: string): Promise<WeekPlan> {
  const { data: plan } = await supabase
    .from("meal_plans")
    .select("id, start_date, end_date")
    .eq("household_id", householdId)
    .eq("start_date", monday)
    .maybeSingle();
  if (!plan) return null;
  const { data: entries } = await supabase
    .from("meal_plan_entries")
    .select(
      "id, date, slot, locked, recipe_id, session:cooking_sessions(cook_date), recipe:recipes(id, name, kcal_per_serving, protein_per_serving, prep_minutes, fits_container)",
    )
    .eq("plan_id", plan.id)
    .order("date");
  return { ...plan, entries: (entries ?? []) as unknown as PlanEntryRow[] };
}

/** Wpisy z dowolnych planów gospodarstwa w zakresie dat (np. dziś i jutro, historia). */
export async function loadEntriesBetween(supabase: SupabaseClient, householdId: string, from: string, to: string) {
  const { data } = await supabase
    .from("meal_plan_entries")
    .select(
      "id, date, slot, locked, recipe_id, session:cooking_sessions(cook_date), recipe:recipes(id, name, kcal_per_serving, protein_per_serving, prep_minutes, fits_container), plan:meal_plans!inner(household_id)",
    )
    .eq("plan.household_id", householdId)
    .gte("date", from)
    .lte("date", to)
    .order("date");
  return (data ?? []) as unknown as PlanEntryRow[];
}

export async function loadHistory(supabase: SupabaseClient, householdId: string, before: string) {
  const rows = await loadEntriesBetween(supabase, householdId, addDays(before, -14), addDays(before, -1));
  return rows.filter((r) => r.recipe_id).map((r) => ({ recipeId: r.recipe_id!, date: r.date }));
}

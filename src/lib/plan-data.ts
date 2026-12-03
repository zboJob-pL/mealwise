import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDays } from "@/lib/dates";
import type { PlannerRecipe, PlanSlot } from "@/lib/planner";
import { planDay, type DayMeal, type MemberDay, type SnackOption } from "@/lib/portions";
import { effectiveTargets, type NutritionProfile } from "@/lib/targets";

export type PlanEntryRow = {
  id: string;
  date: string;
  slot: PlanSlot | "przekaska";
  locked: boolean;
  recipe_id: string | null;
  session: { cook_date: string } | null;
  recipe: {
    id: string;
    name: string;
    kcal_per_serving: number;
    protein_per_serving: number;
    fat_per_serving: number;
    carbs_per_serving: number;
    prep_minutes: number;
    fits_container: boolean;
    servings: number;
    total_grams: number;
    photo_path: string | null;
    tags: string[];
  } | null;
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
      "id, date, slot, locked, recipe_id, session:cooking_sessions(cook_date), recipe:recipes(id, name, kcal_per_serving, protein_per_serving, fat_per_serving, carbs_per_serving, prep_minutes, fits_container, servings, total_grams, photo_path, tags)",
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
      "id, date, slot, locked, recipe_id, session:cooking_sessions(cook_date), recipe:recipes(id, name, kcal_per_serving, protein_per_serving, fat_per_serving, carbs_per_serving, prep_minutes, fits_container, servings, total_grams, photo_path, tags), plan:meal_plans!inner(household_id)",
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

const SNACK_PRODUCTS: { name: string; grams: number; amount: string }[] = [
  { name: "Skyr naturalny", grams: 150, amount: "150 g" },
  { name: "Jogurt proteinowy", grams: 200, amount: "1 szt." },
  { name: "Serek wiejski", grams: 200, amount: "1 szt." },
  { name: "Twaróg półtłusty", grams: 150, amount: "150 g" },
];

/** Przekąski do uzupełniania białka: przepisy z typem „przekąska” + białkowe produkty z katalogu. */
export async function loadSnackOptions(supabase: SupabaseClient, householdId: string): Promise<SnackOption[]> {
  const [{ data: recipes }, { data: products }] = await Promise.all([
    supabase
      .from("recipes")
      .select("id, name, kcal_per_serving, protein_per_serving")
      .eq("household_id", householdId)
      .contains("meal_types", ["przekaska"]),
    supabase
      .from("ingredients")
      .select("id, name, kcal, protein")
      .is("household_id", null)
      .in("name", SNACK_PRODUCTS.map((p) => p.name)),
  ]);
  return [
    ...(recipes ?? []).map((r) => ({
      id: r.id,
      name: r.name,
      amount: "1 porcja",
      kcal: Math.round(Number(r.kcal_per_serving)),
      protein: Math.round(Number(r.protein_per_serving)),
    })),
    ...(products ?? []).map((p) => {
      const def = SNACK_PRODUCTS.find((x) => x.name === p.name)!;
      return {
        id: p.id,
        name: p.name,
        amount: def.amount,
        kcal: Math.round((Number(p.kcal) * def.grams) / 100),
        protein: Math.round((Number(p.protein) * def.grams) / 100),
      };
    }),
  ];
}

export type MemberProfileRow = NutritionProfile & { id: string; display_name: string };

export async function loadMemberProfiles(supabase: SupabaseClient, householdId: string) {
  const { data } = await supabase
    .from("household_members")
    .select(
      "id, display_name, sex, birth_year, height_cm, weight_kg, activity, training_from, training_to, kcal_override, protein_override, fat_override, carbs_override",
    )
    .eq("household_id", householdId)
    .order("created_at");
  return (data ?? []) as MemberProfileRow[];
}

/** Porcje każdego domownika na dany dzień (liczone na bieżąco z planu i profili). */
export function portionsForDay(
  date: string,
  entries: PlanEntryRow[],
  members: MemberProfileRow[],
  snacks: SnackOption[],
): MemberDay[] {
  const meals: DayMeal[] = entries
    .filter((e) => e.date === date && e.recipe)
    .map((e) => ({
      slot: e.slot,
      recipeId: e.recipe!.id,
      name: e.recipe!.name,
      kcal: Number(e.recipe!.kcal_per_serving),
      protein: Number(e.recipe!.protein_per_serving),
      fat: Number(e.recipe!.fat_per_serving),
      carbs: Number(e.recipe!.carbs_per_serving),
      servingGrams: Number(e.recipe!.total_grams) / Math.max(1, e.recipe!.servings),
    }));
  if (meals.length === 0) return [];
  return planDay(
    meals,
    members.map((m) => ({ id: m.id, name: m.display_name, targets: effectiveTargets(m, date) })),
    snacks,
  );
}

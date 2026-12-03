"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { addDays, todayPL } from "@/lib/dates";
import { requireHousehold } from "@/lib/session";
import { buildShoppingList, type ShoppingRecipe } from "@/lib/shopping";

async function activeList() {
  const ctx = await requireHousehold();
  const { supabase, household } = ctx;
  let { data: list } = await supabase
    .from("shopping_lists")
    .select("id")
    .eq("household_id", household.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!list) {
    const ins = await supabase.from("shopping_lists").insert({ household_id: household.id }).select("id").single();
    list = ins.data;
  }
  if (!list) throw new Error("Nie udało się utworzyć listy");
  return { ...ctx, listId: list.id as string };
}

type EntryRow = {
  date: string;
  session: { cook_date: string } | null;
  recipe: {
    servings: number;
    recipe_ingredients: {
      amount: number;
      unit: string;
      ingredient: { id: string; name: string; department: string; default_unit: string; unit_conversions: { unit: string; grams: number }[] };
    }[];
  } | null;
};

/** scope "plan": dni ostatnio ułożonego planu (od dziś); "session": najbliższa sesja gotowania. */
export async function generateShoppingList(scope: "plan" | "session"): Promise<{ error?: string; count?: number }> {
  const { supabase, household, listId } = await activeList();
  const today = todayPL();

  // Zakres ostatnio ułożonego planu, który jeszcze trwa (np. czwartek–sobota).
  const { data: lastPlan } = await supabase
    .from("meal_plans")
    .select("start_date, end_date")
    .eq("household_id", household.id)
    .gte("end_date", today)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  const rangeFrom = lastPlan && lastPlan.start_date > today ? lastPlan.start_date : today;
  const rangeTo = lastPlan?.end_date ?? addDays(today, 13);

  const [{ data }, { count: eaters }] = await Promise.all([
    supabase
      .from("meal_plan_entries")
      .select(
        "date, session:cooking_sessions(cook_date), recipe:recipes(servings, recipe_ingredients(amount, unit, ingredient:ingredients(id, name, department, default_unit, unit_conversions(unit, grams)))), plan:meal_plans!inner(household_id)",
      )
      .eq("plan.household_id", household.id)
      .gte("date", scope === "plan" ? rangeFrom : today)
      .lte("date", scope === "plan" ? rangeTo : addDays(today, 13)),
    supabase.from("household_members").select("id", { count: "exact", head: true }).eq("household_id", household.id),
  ]);
  let entries = ((data ?? []) as unknown as EntryRow[]).filter((e) => e.recipe);
  if (entries.length === 0) return { error: "Brak zaplanowanych posiłków. Najpierw ułóż plan." };

  if (scope === "session") {
    const next = entries
      .map((e) => e.session?.cook_date)
      .filter((d): d is string => Boolean(d) && d! >= today)
      .sort()[0];
    if (!next) return { error: "Brak nadchodzącej sesji gotowania." };
    entries = entries.filter((e) => e.session?.cook_date === next);
  }

  const meals: ShoppingRecipe[] = entries.map((e) => ({
    servings: e.recipe!.servings,
    ingredients: e.recipe!.recipe_ingredients.map((ri) => ({
      amount: Number(ri.amount),
      unit: ri.unit,
      ingredient: {
        id: ri.ingredient.id,
        name: ri.ingredient.name,
        department: ri.ingredient.department,
        default_unit: ri.ingredient.default_unit,
        conversions: Object.fromEntries(ri.ingredient.unit_conversions.map((c) => [c.unit, Number(c.grams)])),
      },
    })),
  }));
  const lines = buildShoppingList(meals, eaters ?? 1);
  const dates = entries.map((e) => e.date).sort();

  const { error } = await supabase.rpc("sync_shopping_list", {
    p_list: listId,
    p_from: dates[0],
    p_to: dates[dates.length - 1],
    p_items: lines,
  });
  if (error) return { error: "Nie udało się zapisać listy." };
  revalidatePath("/lista");
  return { count: lines.length };
}

export async function addManualItem(name: string): Promise<{ error?: string }> {
  const parsed = z.string().trim().min(1).max(120).safeParse(name);
  if (!parsed.success) return { error: "Wpisz nazwę" };
  const { supabase, listId } = await activeList();
  // dział z katalogu, jeśli produkt o tej nazwie istnieje
  const { data: match } = await supabase
    .from("ingredients")
    .select("id, department")
    .ilike("name", parsed.data.replace(/[%_\\]/g, (c) => `\\${c}`))
    .limit(1)
    .maybeSingle();
  const { error } = await supabase.from("shopping_items").insert({
    list_id: listId,
    name: parsed.data,
    manual: true,
    department: match?.department ?? "inne",
  });
  if (error) return { error: "Nie udało się dodać." };
  revalidatePath("/lista");
  return {};
}

export async function clearChecked() {
  const { supabase, listId } = await activeList();
  await supabase.from("shopping_items").delete().eq("list_id", listId).eq("checked", true);
  revalidatePath("/lista");
}

export async function clearAll() {
  const { supabase, listId } = await activeList();
  await supabase.from("shopping_items").delete().eq("list_id", listId);
  await supabase.from("shopping_lists").update({ from_date: null, to_date: null }).eq("id", listId);
  revalidatePath("/lista");
}

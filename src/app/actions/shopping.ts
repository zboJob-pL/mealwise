"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { addDays, todayPL } from "@/lib/dates";
import { requireHousehold } from "@/lib/session";
import { buildShoppingList, packageQuantity, type ShoppingRecipe } from "@/lib/shopping";
import { toGrams } from "@/lib/units";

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

type IngredientRow = {
  id: string;
  name: string;
  department: string;
  default_unit: string;
  package_g: number | null;
  package_label: string | null;
  pantry: boolean;
  unit_conversions: { unit: string; grams: number }[];
};

type RecipeRow = {
  servings: number;
  recipe_ingredients: { amount: number; unit: string; serve_with: boolean; position: number; ingredient: IngredientRow }[];
};

type EntryRow = {
  date: string;
  side_ingredient_id: string | null;
  servings: Record<string, number> | null;
  session: { cook_date: string } | null;
  recipe: RecipeRow | null;
};

type ItemRow = {
  date: string;
  member_id: string | null;
  amount: number;
  unit: string;
  ingredient: IngredientRow | null;
  recipe: RecipeRow | null;
};

const INGREDIENT_COLS =
  "id, name, department, default_unit, package_g, package_label, pantry, unit_conversions(unit, grams)";
const RECIPE_COLS = `servings, recipe_ingredients(amount, unit, serve_with, position, ingredient:ingredients(${INGREDIENT_COLS}))`;

/** Składniki przepisu do kupienia: bez dodatków do wyboru, z wyjątkiem wybranego (albo domyślnego). */
function recipeLines(recipe: RecipeRow, sideId: string | null) {
  const sides = recipe.recipe_ingredients.filter((ri) => ri.serve_with).sort((a, b) => a.position - b.position);
  const side = sides.find((ri) => ri.ingredient.id === sideId) ?? sides[0];
  return recipe.recipe_ingredients.filter((ri) => !ri.serve_with || ri === side);
}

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

  const [{ data }, { data: memberRows }, { data: prefRows }] = await Promise.all([
    supabase
      .from("meal_plan_entries")
      .select(
        `date, side_ingredient_id, servings, session:cooking_sessions(cook_date), recipe:recipes(${RECIPE_COLS}), plan:meal_plans!inner(household_id)`,
      )
      .eq("plan.household_id", household.id)
      .gte("date", scope === "plan" ? rangeFrom : today)
      .lte("date", scope === "plan" ? rangeTo : addDays(today, 13)),
    supabase.from("household_members").select("id, default_servings").eq("household_id", household.id),
    supabase
      .from("household_ingredient_prefs")
      .select("ingredient_id, package_g, package_label, pantry")
      .eq("household_id", household.id),
  ]);
  const prefs = new Map((prefRows ?? []).map((p) => [p.ingredient_id as string, p]));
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

  const dates = entries.map((e) => e.date).sort();
  const from = scope === "plan" ? rangeFrom : dates[0];
  const to = scope === "plan" ? rangeTo : dates[dates.length - 1];
  // rzeczy dopisane do posiłków i przekąski w tych dniach
  const { data: itemRows } = await supabase
    .from("meal_items")
    .select(`date, member_id, amount, unit, ingredient:ingredients(${INGREDIENT_COLS}), recipe:recipes(${RECIPE_COLS})`)
    .eq("household_id", household.id)
    .gte("date", from)
    .lte("date", to);
  const items = (itemRows ?? []) as unknown as ItemRow[];

  const toShopping = (ri: { amount: number; unit: string; ingredient: IngredientRow }) => {
    const pref = prefs.get(ri.ingredient.id);
    const hasPackagePref = pref && pref.package_g !== null;
    return {
      amount: Number(ri.amount),
      unit: ri.unit,
      ingredient: {
        id: ri.ingredient.id,
        name: ri.ingredient.name,
        department: ri.ingredient.department,
        default_unit: ri.ingredient.default_unit,
        conversions: Object.fromEntries(ri.ingredient.unit_conversions.map((c) => [c.unit, Number(c.grams)])),
        package_g: hasPackagePref ? Number(pref.package_g) : ri.ingredient.package_g === null ? null : Number(ri.ingredient.package_g),
        package_label: hasPackagePref ? pref.package_label : ri.ingredient.package_label,
        pantry: pref?.pantry ?? ri.ingredient.pantry,
      },
    };
  };
  const members = (memberRows ?? []) as { id: string; default_servings: number | null }[];
  const people = Math.max(1, members.length);
  /** ile porcji dania zjedzą wszyscy razem (każdy może jeść inną liczbę porcji) */
  const totalServings = (e: EntryRow) =>
    members.length === 0
      ? 1
      : members.reduce((sum, m) => {
          const own = e.servings?.[m.id];
          return sum + (typeof own === "number" && own >= 0 ? own : Number(m.default_servings ?? 1) || 1);
        }, 0);

  const meals: ShoppingRecipe[] = [
    // lista mnoży przez liczbę domowników, więc dzielnik = porcje przepisu × domownicy / zjedzone porcje
    ...entries.flatMap((e): ShoppingRecipe[] => {
      const eaten = totalServings(e);
      if (eaten <= 0) return [];
      return [
        {
          servings: (Math.max(1, e.recipe!.servings) * people) / eaten,
          ingredients: recipeLines(e.recipe!, e.side_ingredient_id).map(toShopping),
        },
      ];
    }),
    // dla jednej osoby: dzielnik = liczba domowników (lista liczy porcje na wszystkich)
    ...items.flatMap((i): ShoppingRecipe[] => {
      const share = i.member_id ? people : 1;
      if (i.ingredient) return [{ servings: share, ingredients: [toShopping({ amount: i.amount, unit: i.unit, ingredient: i.ingredient })] }];
      if (i.recipe && Number(i.amount) > 0) {
        return [
          {
            servings: (Math.max(1, i.recipe.servings) * share) / Number(i.amount),
            ingredients: recipeLines(i.recipe, null).map(toShopping),
          },
        ];
      }
      return [];
    }),
  ];
  const lines = buildShoppingList(meals, people);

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

const idSchema = z.uuid();

async function savePref(ingredientId: string, values: { pantry?: boolean; package_g?: number | null; package_label?: string | null }) {
  const { supabase, household, listId } = await activeList();
  const id = idSchema.parse(ingredientId);
  const { data: current } = await supabase
    .from("household_ingredient_prefs")
    .select("package_g, package_label, pantry")
    .eq("household_id", household.id)
    .eq("ingredient_id", id)
    .maybeSingle();
  const { error } = await supabase.from("household_ingredient_prefs").upsert({
    household_id: household.id,
    ingredient_id: id,
    package_g: current?.package_g ?? null,
    package_label: current?.package_label ?? null,
    pantry: current?.pantry ?? null,
    ...values,
    updated_at: new Date().toISOString(),
  });
  return { supabase, listId, id, error };
}

/** „Zawsze mam w domu”: produkt trafia do sekcji „Sprawdź w domu” teraz i przy kolejnych listach. */
export async function setIngredientPantry(ingredientId: string, pantry: boolean): Promise<{ error?: string }> {
  const { supabase, listId, id, error } = await savePref(ingredientId, { pantry });
  if (error) return { error: "Nie udało się zapisać." };
  await supabase.from("shopping_items").update({ pantry, have: false }).eq("list_id", listId).eq("ingredient_id", id);
  revalidatePath("/lista");
  return {};
}

const packageSchema = z.object({
  amount: z.number().positive().max(100000),
  unit: z.enum(["g", "kg", "ml", "l", "szt."]),
});

/** Rozmiar opakowania w sklepie dla produktu (np. 1 l, 700 g, 10 szt.). Przelicza ilości na bieżącej liście. */
export async function setIngredientPackage(
  ingredientId: string,
  pkg: { amount: number; unit: string } | null,
): Promise<{ error?: string }> {
  let package_g: number | null = null;
  let package_label: string | null = null;
  if (pkg) {
    const parsed = packageSchema.safeParse(pkg);
    if (!parsed.success) return { error: "Podaj rozmiar opakowania, np. 700 g albo 1 l." };
    const { amount, unit } = parsed.data;
    const { supabase } = await activeList();
    const { data: conv } = await supabase
      .from("unit_conversions")
      .select("unit, grams")
      .eq("ingredient_id", idSchema.parse(ingredientId));
    const conversions = Object.fromEntries((conv ?? []).map((c) => [c.unit, Number(c.grams)]));
    package_g = toGrams(amount, unit, conversions);
    if (!package_g) return { error: "Dla tego produktu nie znam wagi 1 sztuki. Podaj opakowanie w g albo ml." };
    package_label = `${amount.toLocaleString("pl-PL", { maximumFractionDigits: 2 })} ${unit}`;
  }
  const { supabase, listId, id, error } = await savePref(ingredientId, { package_g, package_label });
  if (error) return { error: "Nie udało się zapisać." };

  const { data: items } = await supabase
    .from("shopping_items")
    .select("id, need_g, need, quantity")
    .eq("list_id", listId)
    .eq("ingredient_id", id);
  for (const item of items ?? []) {
    const needG = Number(item.need_g ?? 0);
    const exact = item.need ?? item.quantity;
    const quantity = package_g ? packageQuantity(needG, { package_g, package_label }) : null;
    await supabase
      .from("shopping_items")
      .update({ quantity: quantity ?? exact, need: quantity ? exact : null })
      .eq("id", item.id);
  }
  revalidatePath("/lista");
  return {};
}

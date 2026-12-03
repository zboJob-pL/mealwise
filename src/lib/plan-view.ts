/**
 * Widok planu liczony z danych (bez zapytań): wspólny dla serwera i lokalnej bazy w telefonie.
 */
import type { PlanSlot } from "@/lib/planner";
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

export type MemberProfileRow = NutritionProfile & { id: string; display_name: string };

export const SNACK_PRODUCTS: { name: string; grams: number; amount: string }[] = [
  { name: "Skyr naturalny", grams: 150, amount: "150 g" },
  { name: "Jogurt proteinowy", grams: 200, amount: "1 szt." },
  { name: "Serek wiejski", grams: 200, amount: "1 szt." },
  { name: "Twaróg półtłusty", grams: 150, amount: "150 g" },
];

type SnackRecipeRow = { id: string; name: string; kcal_per_serving: number | string; protein_per_serving: number | string };
type SnackProductRow = { id: string; name: string; kcal: number | string; protein: number | string };

/** Przekąski do uzupełniania białka: przepisy z typem „przekąska” + białkowe produkty z katalogu. */
export function buildSnackOptions(recipes: SnackRecipeRow[], products: SnackProductRow[]): SnackOption[] {
  return [
    ...recipes.map((r) => ({
      id: r.id,
      name: r.name,
      amount: "1 porcja",
      kcal: Math.round(Number(r.kcal_per_serving)),
      protein: Math.round(Number(r.protein_per_serving)),
    })),
    ...products
      .filter((p) => SNACK_PRODUCTS.some((x) => x.name === p.name))
      .map((p) => {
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

/** Porcje każdego domownika na dany dzień (liczone na bieżąco z planu i profili). */
export function portionsForDay(
  date: string,
  entries: PlanEntryRow[],
  members: MemberProfileRow[],
  snacks: SnackOption[],
  maxSnacks = 1,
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
    maxSnacks,
  );
}

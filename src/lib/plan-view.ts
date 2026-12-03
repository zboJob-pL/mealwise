/**
 * Widok planu liczony z danych (bez zapytań): wspólny dla serwera i lokalnej bazy w telefonie.
 */
import type { PlanSlot } from "@/lib/planner";
import type { MealItem, SideOption, SnackOption } from "@/lib/meal-items";
import { planDay, type DayMeal, type MemberDay } from "@/lib/portions";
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
  /** dodatki do wyboru z przepisu i ten wybrany w tym posiłku */
  sides: SideOption[];
  side: SideOption | null;
};

export type MemberProfileRow = NutritionProfile & { id: string; display_name: string };

/** Porcje i suma dnia każdego domownika: posiłki (z wybranym dodatkiem) + dopisane rzeczy i przekąski. */
export function portionsForDay(
  date: string,
  entries: PlanEntryRow[],
  members: MemberProfileRow[],
  items: MealItem[],
): MemberDay[] {
  const meals = dayMeals(date, entries);
  const dayItems = items.filter((i) => i.date === date);
  if (meals.length === 0 && dayItems.length === 0) return [];
  return planDay(meals, memberInputs(members, date), [], 0, (memberId) => itemsTotal(dayItems, memberId));
}

/**
 * Przekąski dobrane do celu każdej osoby przy układaniu planu (różne w ciągu dnia, najwyżej `maxSnacks`).
 * `items`: rzeczy dopisane ręcznie, które już się liczą.
 */
export function autoSnacksForDay(
  date: string,
  entries: PlanEntryRow[],
  members: MemberProfileRow[],
  items: MealItem[],
  options: SnackOption[],
  maxSnacks: number,
) {
  const meals = dayMeals(date, entries);
  if (meals.length === 0 || maxSnacks <= 0) return [];
  const dayItems = items.filter((i) => i.date === date);
  return planDay(meals, memberInputs(members, date), options, maxSnacks, (memberId) => itemsTotal(dayItems, memberId)).flatMap(
    (d) => d.snacks.map((snack, position) => ({ memberId: d.memberId, snack, position })),
  );
}

function dayMeals(date: string, entries: PlanEntryRow[]): DayMeal[] {
  return entries
    .filter((e) => e.date === date && e.recipe)
    .map((e) => {
      const side = e.side?.macros;
      return {
        slot: e.slot,
        recipeId: e.recipe!.id,
        name: e.recipe!.name,
        kcal: Number(e.recipe!.kcal_per_serving) + (side?.kcal ?? 0),
        protein: Number(e.recipe!.protein_per_serving) + (side?.protein ?? 0),
        fat: Number(e.recipe!.fat_per_serving) + (side?.fat ?? 0),
        carbs: Number(e.recipe!.carbs_per_serving) + (side?.carbs ?? 0),
        servingGrams: Number(e.recipe!.total_grams) / Math.max(1, e.recipe!.servings),
      };
    });
}

function memberInputs(members: MemberProfileRow[], date: string) {
  return members.map((m) => ({ id: m.id, name: m.display_name, targets: effectiveTargets(m, date) }));
}

/** Suma rzeczy, które je dana osoba (dla wszystkich albo tylko dla niej). */
export function itemsTotal(items: MealItem[], memberId: string) {
  return items
    .filter((i) => !i.member_id || i.member_id === memberId)
    .reduce((s, i) => ({ kcal: s.kcal + i.macros.kcal, protein: s.protein + i.macros.protein }), { kcal: 0, protein: 0 });
}

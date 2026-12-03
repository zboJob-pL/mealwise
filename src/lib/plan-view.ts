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
  session: { id: string; cook_date: string; extra: Record<string, number> } | null;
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
  /** porcje osób zmienione przy tym daniu (reszta je swoją domyślną liczbę porcji) */
  servings: Record<string, number>;
  /** dodatki do wyboru z przepisu i ten wybrany w tym posiłku */
  sides: SideOption[];
  side: SideOption | null;
};

export type MemberProfileRow = NutritionProfile & { id: string; display_name: string; default_servings?: number | null };

/** Porcje i suma dnia każdego domownika: posiłki (z wybranym dodatkiem) + dopisane rzeczy i przekąski. */
export function portionsForDay(
  date: string,
  entries: PlanEntryRow[],
  members: MemberProfileRow[],
  items: MealItem[],
): MemberDay[] {
  const meals = dayMeals(date, entries, members);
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
  const meals = dayMeals(date, entries, members);
  if (meals.length === 0 || maxSnacks <= 0) return [];
  const dayItems = items.filter((i) => i.date === date);
  return planDay(meals, memberInputs(members, date), options, maxSnacks, (memberId) => itemsTotal(dayItems, memberId)).flatMap(
    (d) => d.snacks.map((snack, position) => ({ memberId: d.memberId, snack, position })),
  );
}

/** Ile porcji dania je osoba: ustawione przy daniu, inaczej jej domyślna liczba porcji. */
export function servingsOf(entry: Pick<PlanEntryRow, "servings">, member: Pick<MemberProfileRow, "id" | "default_servings">) {
  const own = entry.servings?.[member.id];
  if (typeof own === "number" && own >= 0) return own;
  return Number(member.default_servings ?? 1) || 1;
}

function dayMeals(date: string, entries: PlanEntryRow[], members: MemberProfileRow[] = []): DayMeal[] {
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
        servingsFor: (memberId: string) => {
          const m = members.find((x) => x.id === memberId);
          return m ? servingsOf(e, m) : 1;
        },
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

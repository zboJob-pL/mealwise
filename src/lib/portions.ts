/**
 * Wszyscy domownicy jedzą te same porcje. Brakujące kcal i białko do celu każdej osoby
 * dobierają przekąski (np. skyr): najpierw białkowe, potem te, które najlepiej domykają kcal.
 */
import type { Macros } from "./nutrition";

export type DayMeal = {
  slot: string;
  recipeId: string;
  name: string;
  /** wartości na 1 porcję bazową przepisu */
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  /** masa 1 porcji w gramach (0 = nieznana) */
  servingGrams: number;
};

export type SnackOption = { id: string; name: string; amount: string; kcal: number; protein: number };

export type MemberInput = { id: string; name: string; targets: Macros | null };

export type MemberDay = {
  memberId: string;
  name: string;
  factor: number;
  meals: { slot: string; recipeId: string; grams: number | null; kcal: number; protein: number }[];
  snacks: SnackOption[];
  total: { kcal: number; protein: number };
  targets: Macros | null;
};

const PROTEIN_TOLERANCE_G = 8;
/** Brak do celu kcal, poniżej którego nie dokładamy przekąski. */
const KCAL_TOLERANCE = 150;
const MAX_SNACKS = 4;

export function planDay(meals: DayMeal[], members: MemberInput[], snackOptions: SnackOption[]): MemberDay[] {
  const mealRows = meals.map((m) => ({
    slot: m.slot,
    recipeId: m.recipeId,
    grams: m.servingGrams > 0 ? Math.round(m.servingGrams / 10) * 10 : null,
    kcal: Math.round(m.kcal),
    protein: Math.round(m.protein),
  }));
  const mealKcal = mealRows.reduce((s, m) => s + m.kcal, 0);
  const mealProtein = mealRows.reduce((s, m) => s + m.protein, 0);
  const usable = snackOptions.filter((s) => s.kcal > 0);
  const byProtein = [...usable].sort((a, b) => b.protein / b.kcal - a.protein / a.kcal);

  return members.map((member) => {
    const t = member.targets;
    const snacks: SnackOption[] = [];
    let kcal = mealKcal;
    let protein = mealProtein;

    if (t && meals.length > 0) {
      while (snacks.length < MAX_SNACKS) {
        const kcalGap = t.kcal - kcal;
        const proteinGap = t.protein - protein;
        let pick: SnackOption | undefined;
        if (proteinGap > PROTEIN_TOLERANCE_G && kcalGap > 50) {
          // brakuje białka: przekąska o największej zawartości białka na kcal (może się powtórzyć)
          pick = byProtein[0];
        } else if (kcalGap > KCAL_TOLERANCE) {
          // brakuje kcal: przekąska, która najlepiej domknie lukę bez dużego przekroczenia
          pick = [...usable]
            .filter((s) => s.kcal <= kcalGap + 80)
            .sort((a, b) => b.kcal - a.kcal || b.protein - a.protein)[0];
        }
        if (!pick) break;
        snacks.push(pick);
        kcal += pick.kcal;
        protein += pick.protein;
      }
    }

    return {
      memberId: member.id,
      name: member.name,
      factor: 1,
      meals: mealRows,
      snacks,
      total: { kcal: Math.round(kcal), protein: Math.round(protein) },
      targets: t,
    };
  });
}

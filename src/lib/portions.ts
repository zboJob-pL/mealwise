/**
 * Wszyscy domownicy jedzą te same porcje. Brakujące kcal i białko do celu każdej osoby
 * uzupełnia najwyżej jedna przekąska dziennie (np. skyr), jak zwykły posiłek w planie.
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
/** Ile przekąska może przekroczyć brakujące kcal. */
const KCAL_OVERSHOOT = 100;

/**
 * Jedna przekąska dziennie na osobę, jak zwykły posiłek. Większość kcal ma pochodzić z posiłków,
 * więc nie dokładamy kilku przekąsek: mały niedobór zostaje.
 */
export function pickSnack(kcalGap: number, proteinGap: number, options: SnackOption[]): SnackOption | null {
  if (kcalGap <= KCAL_TOLERANCE && proteinGap <= PROTEIN_TOLERANCE_G) return null;
  const usable = options.filter((s) => s.kcal > 0);
  const fitting = usable.filter((s) => s.kcal <= Math.max(kcalGap, 0) + KCAL_OVERSHOOT);
  if (fitting.length === 0) return null;
  if (proteinGap > PROTEIN_TOLERANCE_G) {
    // brakuje białka: najbardziej białkowa przekąska, która mieści się w kcal
    return [...fitting].sort((a, b) => b.protein / b.kcal - a.protein / a.kcal)[0];
  }
  // brakuje kcal: przekąska najbliższa brakującej ilości
  return [...fitting].sort((a, b) => Math.abs(kcalGap - a.kcal) - Math.abs(kcalGap - b.kcal) || b.protein - a.protein)[0];
}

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

  return members.map((member) => {
    const t = member.targets;
    const snack = t && meals.length > 0 ? pickSnack(t.kcal - mealKcal, t.protein - mealProtein, snackOptions) : null;
    const snacks = snack ? [snack] : [];
    const kcal = mealKcal + (snack?.kcal ?? 0);
    const protein = mealProtein + (snack?.protein ?? 0);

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

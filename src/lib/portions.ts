/**
 * Porcje dla każdego domownika: wszyscy jedzą to samo, ale każdy nakłada inną ilość,
 * tak żeby dzień trafiał w jego cel kcal. Brakujące białko uzupełniają przekąski.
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

const MIN_FACTOR = 0.5;
const MAX_FACTOR = 2.5;
const PROTEIN_TOLERANCE_G = 8;
const MAX_SNACKS = 3;

export function planDay(meals: DayMeal[], members: MemberInput[], snackOptions: SnackOption[]): MemberDay[] {
  const mealKcal = meals.reduce((s, m) => s + m.kcal, 0);
  const mealProtein = meals.reduce((s, m) => s + m.protein, 0);
  // najlepsze przekąski: najwięcej białka na kcal
  const ranked = [...snackOptions].filter((s) => s.kcal > 0).sort((a, b) => b.protein / b.kcal - a.protein / a.kcal);

  return members.map((member) => {
    const t = member.targets;
    let factor = 1;
    const snacks: SnackOption[] = [];

    if (t && mealKcal > 0) {
      for (let i = 0; i <= MAX_SNACKS; i++) {
        const snackKcal = snacks.reduce((s, x) => s + x.kcal, 0);
        const snackProtein = snacks.reduce((s, x) => s + x.protein, 0);
        factor = clamp((t.kcal - snackKcal) / mealKcal, MIN_FACTOR, MAX_FACTOR);
        const gap = t.protein - factor * mealProtein - snackProtein;
        if (gap <= PROTEIN_TOLERANCE_G || snacks.length >= MAX_SNACKS || ranked.length === 0) break;
        // kolejna przekąska: inna niż już dobrane, jeśli się da
        snacks.push(ranked.find((s) => !snacks.includes(s)) ?? ranked[0]);
      }
    }

    factor = Math.round(factor * 20) / 20;
    const mealRows = meals.map((m) => ({
      slot: m.slot,
      recipeId: m.recipeId,
      grams: m.servingGrams > 0 ? Math.round((m.servingGrams * factor) / 10) * 10 : null,
      kcal: Math.round(m.kcal * factor),
      protein: Math.round(m.protein * factor),
    }));
    const total = {
      kcal: mealRows.reduce((s, m) => s + m.kcal, 0) + snacks.reduce((s, x) => s + x.kcal, 0),
      protein: mealRows.reduce((s, m) => s + m.protein, 0) + snacks.reduce((s, x) => s + x.protein, 0),
    };
    return { memberId: member.id, name: member.name, factor, meals: mealRows, snacks, total, targets: t };
  });
}

function clamp(n: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, n));
}

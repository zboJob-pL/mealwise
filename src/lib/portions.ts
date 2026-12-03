/**
 * Wszyscy domownicy jedzą te same porcje. Brakujące kcal i białko do celu każdej osoby
 * uzupełniają przekąski między posiłkami (np. skyr), najwyżej tyle, ile ustawiono w gospodarstwie.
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
 * Następna przekąska dnia (zwykły posiłek między posiłkami, ich liczba to ustawienie gospodarstwa).
 * Większość kcal ma pochodzić z posiłków: przekąski są różne, a mały niedobór zostaje.
 */
export function pickSnack(
  kcalGap: number,
  proteinGap: number,
  options: SnackOption[],
  used: SnackOption[] = [],
): SnackOption | null {
  if (kcalGap <= KCAL_TOLERANCE && proteinGap <= PROTEIN_TOLERANCE_G) return null;
  // różne przekąski w ciągu dnia, nie kilka razy to samo
  const usable = options.filter((s) => s.kcal > 0 && !used.some((u) => u.id === s.id));
  const fitting = usable.filter((s) => s.kcal <= Math.max(kcalGap, 0) + KCAL_OVERSHOOT);
  if (fitting.length === 0) return null;
  if (proteinGap > PROTEIN_TOLERANCE_G) {
    // brakuje białka: najbardziej białkowa przekąska, która mieści się w kcal
    return [...fitting].sort((a, b) => b.protein / b.kcal - a.protein / a.kcal)[0];
  }
  // brakuje kcal: przekąska najbliższa brakującej ilości
  return [...fitting].sort((a, b) => Math.abs(kcalGap - a.kcal) - Math.abs(kcalGap - b.kcal) || b.protein - a.protein)[0];
}

export function planDay(
  meals: DayMeal[],
  members: MemberInput[],
  snackOptions: SnackOption[],
  maxSnacks = 1,
): MemberDay[] {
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
    const snacks: SnackOption[] = [];
    let kcal = mealKcal;
    let protein = mealProtein;
    while (t && meals.length > 0 && snacks.length < maxSnacks) {
      const snack = pickSnack(t.kcal - kcal, t.protein - protein, snackOptions, snacks);
      if (!snack) break;
      snacks.push(snack);
      kcal += snack.kcal;
      protein += snack.protein;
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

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
  /** ile porcji je dana osoba (domyślnie 1) */
  servingsFor?: (memberId: string) => number;
};

/** Cokolwiek, co da się dobrać jako przekąskę (szczegóły: SnackOption w meal-items). */
export type SnackLike = { id: string; kcal: number; protein: number };

export type MemberInput = { id: string; name: string; targets: Macros | null };

export type MemberDay<S extends SnackLike = SnackLike> = {
  memberId: string;
  name: string;
  factor: number;
  meals: { slot: string; recipeId: string; servings: number; grams: number | null; kcal: number; protein: number }[];
  /** przekąski dobrane przez planer (przy układaniu planu) */
  snacks: S[];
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
export function pickSnack<S extends SnackLike>(kcalGap: number, proteinGap: number, options: S[], used: S[] = []): S | null {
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

/**
 * Dzień każdego domownika: te same porcje posiłków, a przy układaniu planu (maxSnacks > 0) przekąski do celu.
 * `extra`: to, co osoba już ma poza posiłkami (dopisane produkty, przekąski).
 */
export function planDay<S extends SnackLike>(
  meals: DayMeal[],
  members: MemberInput[],
  snackOptions: S[],
  maxSnacks = 1,
  extra: (memberId: string) => { kcal: number; protein: number } = () => ({ kcal: 0, protein: 0 }),
): MemberDay<S>[] {
  return members.map((member) => {
    const t = member.targets;
    const snacks: S[] = [];
    const ex = extra(member.id);
    const mealRows = meals.map((m) => {
      const n = m.servingsFor ? m.servingsFor(member.id) : 1;
      return {
        slot: m.slot,
        recipeId: m.recipeId,
        servings: n,
        grams: m.servingGrams > 0 && n > 0 ? Math.round((m.servingGrams * n) / 10) * 10 : null,
        kcal: Math.round(m.kcal * n),
        protein: Math.round(m.protein * n),
      };
    });
    const mealKcal = mealRows.reduce((s, m) => s + m.kcal, 0);
    const mealProtein = mealRows.reduce((s, m) => s + m.protein, 0);
    let kcal = mealKcal + ex.kcal;
    let protein = mealProtein + ex.protein;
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

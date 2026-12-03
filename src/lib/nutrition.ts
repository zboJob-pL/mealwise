import { toGrams, type Conversions } from "./units";

export type Macros = { kcal: number; protein: number; fat: number; carbs: number };

export type NutritionIngredient = {
  name: string;
  /** wartości na 100 g */
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  conversions: Conversions;
};

export type NutritionItem = {
  amount: number;
  unit: string;
  ingredient: NutritionIngredient;
  /** dodatek do wyboru (np. twaróg albo dżem do naleśników): liczony osobno, wg wyboru w planie */
  side?: boolean;
};

export const ZERO_MACROS: Macros = { kcal: 0, protein: 0, fat: 0, carbs: 0 };

export function computeRecipeNutrition(items: NutritionItem[], servings: number) {
  const total: Macros = { ...ZERO_MACROS };
  const unconverted: string[] = [];
  let totalGrams = 0;

  for (const { amount, unit, ingredient, side } of items) {
    if (side) continue;
    const grams = toGrams(amount, unit, ingredient.conversions);
    if (grams === null) {
      unconverted.push(ingredient.name);
      continue;
    }
    totalGrams += grams;
    const f = grams / 100;
    total.kcal += ingredient.kcal * f;
    total.protein += ingredient.protein * f;
    total.fat += ingredient.fat * f;
    total.carbs += ingredient.carbs * f;
  }

  const s = Math.max(1, servings);
  const perServing: Macros = {
    kcal: round(total.kcal / s, 0),
    protein: round(total.protein / s, 1),
    fat: round(total.fat / s, 1),
    carbs: round(total.carbs / s, 1),
  };

  return { total, perServing, unconverted, totalGrams: Math.round(totalGrams) };
}

function round(n: number, digits: number) {
  const p = 10 ** digits;
  return Math.round(n * p) / p;
}

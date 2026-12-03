import { toGrams, type Conversions } from "./units";

export type ShoppingIngredient = {
  id: string;
  name: string;
  department: string;
  default_unit: string;
  conversions: Conversions;
};

export type ShoppingRecipe = {
  servings: number;
  ingredients: { amount: number; unit: string; ingredient: ShoppingIngredient }[];
};

export type ShoppingLine = { ingredient_id: string; name: string; quantity: string; department: string };

const MASS_UNITS = new Set(["g", "kg", "ml", "l"]);

/**
 * Sumuje składniki ze wszystkich posiłków planu.
 * `meals`: lista przepisów (jeden wpis = jeden posiłek dla `eaters` osób; sesja gotowania na 3 dni = 3 wpisy).
 */
export function buildShoppingList(meals: ShoppingRecipe[], eaters: number): ShoppingLine[] {
  const acc = new Map<string, { ingredient: ShoppingIngredient; grams: number; other: Map<string, number> }>();

  for (const recipe of meals) {
    const factor = Math.max(1, eaters) / Math.max(1, recipe.servings);
    for (const { amount, unit, ingredient } of recipe.ingredients) {
      const row = acc.get(ingredient.id) ?? { ingredient, grams: 0, other: new Map() };
      const qty = amount * factor;
      const grams = toGrams(qty, unit, ingredient.conversions);
      if (grams !== null) row.grams += grams;
      else row.other.set(unit, (row.other.get(unit) ?? 0) + qty);
      acc.set(ingredient.id, row);
    }
  }

  return [...acc.values()]
    .map(({ ingredient, grams, other }) => {
      const parts: string[] = [];
      if (grams > 0) parts.push(formatGrams(grams, ingredient));
      for (const [unit, qty] of other) parts.push(`${formatCount(qty)} ${unit}`);
      return {
        ingredient_id: ingredient.id,
        name: ingredient.name,
        quantity: parts.join(" + "),
        department: ingredient.department,
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "pl"));
}

function formatGrams(grams: number, ing: ShoppingIngredient) {
  const unit = ing.default_unit;
  if (!MASS_UNITS.has(unit) && ing.conversions[unit]) {
    return `${formatCount(grams / ing.conversions[unit])} ${unit}`;
  }
  const liquid = unit === "ml" || unit === "l";
  if (grams >= 1000) {
    const v = Math.ceil(grams / 100) / 10;
    return `${v.toLocaleString("pl-PL")} ${liquid ? "l" : "kg"}`;
  }
  const step = grams < 50 ? 5 : 10;
  return `${Math.max(step, Math.ceil(grams / step) * step)} ${liquid ? "ml" : "g"}`;
}

/** Sztuki zaokrąglone w górę do połówek (do sklepu lepiej mieć za dużo niż za mało). */
function formatCount(n: number) {
  const v = Math.ceil(n * 2 - 1e-9) / 2;
  return v.toLocaleString("pl-PL", { maximumFractionDigits: 1 });
}

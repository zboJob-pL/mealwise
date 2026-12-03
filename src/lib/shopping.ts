import { toGrams, unitFor, type Conversions } from "./units";

export type ShoppingIngredient = {
  id: string;
  name: string;
  department: string;
  default_unit: string;
  conversions: Conversions;
  /** opakowanie w sklepie, np. 1 l mleka = 1000 g */
  package_g?: number | null;
  package_label?: string | null;
  /** zwykle w domu (przyprawy, oliwa): sekcja „Sprawdź w domu” */
  pantry?: boolean;
};

export type ShoppingRecipe = {
  servings: number;
  ingredients: { amount: number; unit: string; ingredient: ShoppingIngredient }[];
};

export type ShoppingLine = {
  ingredient_id: string;
  name: string;
  /** co kupić, np. „2 × 700 g” albo „450 g” */
  quantity: string;
  department: string;
  /** ile potrzeba do przepisów, gdy różni się od tego, co kupić (np. „1,2 kg”) */
  need: string | null;
  need_g: number | null;
  pantry: boolean;
};

/** Tolerancja, żeby 705 g passaty nie oznaczało dwóch słoików po 700 g. */
const PACKAGE_TOLERANCE = 0.05;

/** Ile opakowań kupić, żeby wystarczyło (zawsze co najmniej jedno). */
export function packagesNeeded(needG: number, packageG: number) {
  return Math.max(1, Math.ceil(needG / packageG - PACKAGE_TOLERANCE));
}

/** Opis zakupu w opakowaniach, np. „2 × 700 g”. */
export function packageQuantity(needG: number, ing: Pick<ShoppingIngredient, "package_g" | "package_label">) {
  if (!ing.package_g || !ing.package_label || needG <= 0) return null;
  return `${packagesNeeded(needG, ing.package_g)} × ${ing.package_label}`;
}

const MASS_UNITS = new Set(["g", "kg", "ml", "l"]);

/**
 * Sumuje składniki ze wszystkich posiłków planu.
 * `meals`: lista przepisów (jeden wpis = jeden posiłek dla `eaters` osób; sesja gotowania na 3 dni = 3 wpisy).
 */
export function buildShoppingList(meals: ShoppingRecipe[], eaters: number): ShoppingLine[] {
  const acc = new Map<string, { ingredient: ShoppingIngredient; grams: number; other: Map<string, number> }>();

  for (const recipe of meals) {
    const factor = Math.max(1, eaters) / (recipe.servings > 0 ? recipe.servings : 1);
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
      for (const [unit, qty] of other) parts.push(`${formatCount(qty)} ${unitFor(roundCount(qty), unit)}`);
      const exact = parts.join(" + ");
      const pkg = other.size === 0 ? packageQuantity(grams, ingredient) : null;
      return {
        ingredient_id: ingredient.id,
        name: ingredient.name,
        quantity: pkg ?? exact,
        department: ingredient.department,
        need: pkg ? exact : null,
        need_g: grams > 0 ? Math.round(grams * 100) / 100 : null,
        pantry: Boolean(ingredient.pantry),
      };
    })
    .sort((a, b) => a.name.localeCompare(b.name, "pl"));
}

export function formatGrams(grams: number, ing: Pick<ShoppingIngredient, "default_unit" | "conversions">) {
  const unit = ing.default_unit;
  if (!MASS_UNITS.has(unit)) {
    const per = ing.conversions[unit] ?? toGrams(1, unit);
    if (per) return `${formatCount(grams / per)} ${unitFor(roundCount(grams / per), unit)}`;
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
function roundCount(n: number) {
  return Math.ceil(n * 2 - 1e-9) / 2;
}

function formatCount(n: number) {
  return roundCount(n).toLocaleString("pl-PL", { maximumFractionDigits: 1 });
}

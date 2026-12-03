/**
 * Rzeczy w posiłkach (bez zapytań, wspólne dla serwera i telefonu): produkty i przepisy dopisane do posiłku
 * albo jako przekąska, dodatki do wyboru z przepisu i ich wartości odżywcze.
 */
import { ZERO_MACROS, type Macros } from "./nutrition";
import { formatAmount, toGrams, unitFor, type Conversions } from "./units";

export type MealSlot = "sniadanie" | "obiad" | "kolacja" | "przekaska";

export type FoodIngredient = {
  id: string;
  name: string;
  default_unit: string;
  /** wartości na 100 g */
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  conversions: Conversions;
  /** zwykła porcja na przekąskę w jednostce produktu (puste = nie jest przekąską) */
  snack_amount: number | null;
};

export type FoodRecipe = {
  id: string;
  name: string;
  kcal_per_serving: number;
  protein_per_serving: number;
  fat_per_serving: number;
  carbs_per_serving: number;
  meal_types: string[];
  tags: string[];
};

export type MealItemRow = {
  id: string;
  date: string;
  slot: MealSlot;
  position: number;
  member_id: string | null;
  ingredient_id: string | null;
  recipe_id: string | null;
  amount: number;
  unit: string;
  auto: boolean;
};

export type MealItem = MealItemRow & {
  name: string;
  /** np. „200 g”, „1 szt.”, „1 porcja” */
  label: string;
  macros: Macros;
  tags: string[];
};

export const SERVING_UNIT = "porcja";

/** Ilość z jednostką po polsku, np. „150 g”, „2 szt.”, „1 porcja”, „2 porcje”. */
export function amountLabel(amount: number, unit: string) {
  return `${formatAmount(amount)} ${unitFor(amount, unit)}`;
}

function scale(m: Macros, f: number): Macros {
  return { kcal: m.kcal * f, protein: m.protein * f, fat: m.fat * f, carbs: m.carbs * f };
}

export function addMacros(a: Macros, b: Macros): Macros {
  return { kcal: a.kcal + b.kcal, protein: a.protein + b.protein, fat: a.fat + b.fat, carbs: a.carbs + b.carbs };
}

/** Wartości produktu w danej ilości (null, gdy jednostki nie da się przeliczyć na gramy). */
export function ingredientMacros(ing: FoodIngredient, amount: number, unit: string): Macros | null {
  const grams = toGrams(amount, unit, ing.conversions);
  if (grams === null) return null;
  return scale({ kcal: ing.kcal, protein: ing.protein, fat: ing.fat, carbs: ing.carbs }, grams / 100);
}

export function recipeMacros(r: FoodRecipe, servings: number): Macros {
  return scale(
    {
      kcal: Number(r.kcal_per_serving),
      protein: Number(r.protein_per_serving),
      fat: Number(r.fat_per_serving),
      carbs: Number(r.carbs_per_serving),
    },
    servings,
  );
}

/** Jednostki, w których można podać ilość produktu (jego własna + przeliczalne). */
export function unitsFor(ing: Pick<FoodIngredient, "default_unit" | "conversions">) {
  const units = [ing.default_unit, ...Object.keys(ing.conversions), "g"];
  return [...new Set(units)];
}

export function resolveItem(
  row: MealItemRow,
  ingredients: Map<string, FoodIngredient>,
  recipes: Map<string, FoodRecipe>,
): MealItem | null {
  const amount = Number(row.amount);
  if (row.recipe_id) {
    const r = recipes.get(row.recipe_id);
    if (!r) return null;
    return { ...row, amount, name: r.name, label: amountLabel(amount, SERVING_UNIT), macros: recipeMacros(r, amount), tags: r.tags };
  }
  const ing = row.ingredient_id ? ingredients.get(row.ingredient_id) : undefined;
  if (!ing) return null;
  return {
    ...row,
    amount,
    name: ing.name,
    label: amountLabel(amount, row.unit),
    macros: ingredientMacros(ing, amount, row.unit) ?? { ...ZERO_MACROS },
    tags: [],
  };
}

/** Przekąska do wyboru: przepis z typem „przekąska” (1 porcja) albo produkt z ustawioną porcją. */
export type SnackOption = {
  id: string;
  kind: "recipe" | "ingredient";
  name: string;
  amount: number;
  unit: string;
  /** np. „150 g” */
  label: string;
  kcal: number;
  protein: number;
};

export function snackOptions(recipes: FoodRecipe[], ingredients: FoodIngredient[]): SnackOption[] {
  const fromRecipes = recipes
    .filter((r) => r.meal_types.includes("przekaska"))
    .map((r): SnackOption => {
      const m = recipeMacros(r, 1);
      return {
        id: r.id,
        kind: "recipe",
        name: r.name,
        amount: 1,
        unit: SERVING_UNIT,
        label: amountLabel(1, SERVING_UNIT),
        kcal: Math.round(m.kcal),
        protein: Math.round(m.protein),
      };
    });
  const fromProducts = ingredients
    .filter((i) => i.snack_amount && i.snack_amount > 0)
    .flatMap((i): SnackOption[] => {
      const amount = Number(i.snack_amount);
      const m = ingredientMacros(i, amount, i.default_unit);
      if (!m) return [];
      return [
        {
          id: i.id,
          kind: "ingredient",
          name: i.name,
          amount,
          unit: i.default_unit,
          label: amountLabel(amount, i.default_unit),
          kcal: Math.round(m.kcal),
          protein: Math.round(m.protein),
        },
      ];
    });
  return [...fromRecipes, ...fromProducts].sort((a, b) => a.name.localeCompare(b.name, "pl"));
}

/** Dodatek do wyboru z przepisu (np. twaróg albo dżem do naleśników), ilość na 1 porcję. */
export type SideOption = { ingredientId: string; name: string; label: string; macros: Macros };

export function sideOptions(
  rows: { ingredient_id: string; amount: number; unit: string; position: number }[],
  servings: number,
  ingredients: Map<string, FoodIngredient>,
): SideOption[] {
  const s = Math.max(1, servings);
  return [...rows]
    .sort((a, b) => a.position - b.position)
    .flatMap((r) => {
      const ing = ingredients.get(r.ingredient_id);
      if (!ing) return [];
      const amount = Number(r.amount) / s;
      return [
        {
          ingredientId: ing.id,
          name: ing.name,
          label: amountLabel(amount, r.unit),
          macros: ingredientMacros(ing, amount, r.unit) ?? { ...ZERO_MACROS },
        },
      ];
    });
}

/** Wybrany dodatek: ten z planu, a gdy go nie ma (albo zniknął z przepisu), pierwszy z przepisu. */
export function chosenSide(options: SideOption[], chosenId: string | null) {
  return options.find((o) => o.ingredientId === chosenId) ?? options[0] ?? null;
}

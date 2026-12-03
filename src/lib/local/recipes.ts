"use client";
// Przepisy i produkty zapisywane w telefonie: działają bez internetu, serwer dostaje je przy synchronizacji.
import { localDb } from "@/lib/local/db";
import { localDelete, localInsert, localRpc } from "@/lib/local/sync";
import { computeRecipeNutrition } from "@/lib/nutrition";
import { ingredientSchema, recipeSchema, type NewIngredientInput, type RecipeInput } from "@/lib/recipe-schema";
import { createClient } from "@/lib/supabase/client";
import type { Ingredient, Recipe, RecipeIngredientRow } from "@/lib/types";

const PHOTO_BUCKET = "recipe-photos";

async function withConversions(rows: Record<string, unknown>[]): Promise<Ingredient[]> {
  const db = localDb();
  const convs = await db
    .t("unit_conversions")
    .where("ingredient_id")
    .anyOf(rows.map((r) => String(r.id)))
    .toArray();
  return rows.map((r) => ({
    ...(r as unknown as Ingredient),
    unit_conversions: convs
      .filter((c) => c.ingredient_id === r.id)
      .map((c) => ({ unit: String(c.unit), grams: Number(c.grams) })),
  }));
}

/** Produkty z katalogu (wspólnego i domu) pasujące do wpisanego tekstu. */
export async function searchIngredientsLocal(householdId: string, term: string, limit = 8) {
  const q = term.trim().toLocaleLowerCase("pl");
  if (!q) return [];
  const db = localDb();
  const rows = await db
    .t("ingredients")
    .filter((i) => (!i.household_id || i.household_id === householdId) && String(i.name).toLocaleLowerCase("pl").includes(q))
    .toArray();
  rows.sort((a, b) => {
    const an = String(a.name).toLocaleLowerCase("pl");
    const bn = String(b.name).toLocaleLowerCase("pl");
    return Number(!an.startsWith(q)) - Number(!bn.startsWith(q)) || an.localeCompare(bn, "pl");
  });
  return withConversions(rows.slice(0, limit));
}

/** Nowy produkt w katalogu domu. */
export async function createIngredientLocal(
  householdId: string,
  input: NewIngredientInput,
): Promise<{ error?: string; ingredient?: Ingredient }> {
  const parsed = ingredientSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { piece_grams, ...data } = parsed.data;
  const name = data.name.replace(/\s+/g, " ");
  const lower = name.toLocaleLowerCase("pl");
  const clash = await localDb()
    .t("ingredients")
    .filter((i) => (!i.household_id || i.household_id === householdId) && String(i.name).toLocaleLowerCase("pl") === lower)
    .first();
  if (clash) return { error: "Taki produkt już istnieje." };

  const id = crypto.randomUUID();
  const row = { ...data, name, id, household_id: householdId, nutrition_source: "recznie" as const };
  await localInsert("ingredients", row);
  const conversions: { unit: string; grams: number }[] = [];
  if (piece_grams && piece_grams > 0 && !["g", "kg", "ml", "l"].includes(data.default_unit)) {
    await localInsert("unit_conversions", { ingredient_id: id, unit: data.default_unit, grams: piece_grams });
    conversions.push({ unit: data.default_unit, grams: piece_grams });
  }
  return { ingredient: { ...row, unit_conversions: conversions } };
}

/** Przepis z lokalnej bazy z pełnymi danymi składników (do edycji). */
export async function loadRecipeForEdit(id: string) {
  const db = localDb();
  return db.transaction("r", db.tables, async () => {
    const recipe = (await db.t("recipes").get(id)) as unknown as Recipe | undefined;
    if (!recipe) return { recipe: null, ingredients: [] as RecipeIngredientRow[] };
    const rows = await db.t("recipe_ingredients").where("recipe_id").equals(id).toArray();
    const ings = await withConversions(
      ((await db.t("ingredients").bulkGet(rows.map((r) => String(r.ingredient_id)))) as (Record<string, unknown> | undefined)[]).filter(
        (x): x is Record<string, unknown> => Boolean(x),
      ),
    );
    const byId = new Map(ings.map((i) => [i.id, i]));
    const ingredients = rows
      .map((r) => ({ ...(r as unknown as RecipeIngredientRow), ingredient: byId.get(String(r.ingredient_id))! }))
      .filter((r) => r.ingredient)
      .sort((a, b) => a.position - b.position);
    return { recipe, ingredients };
  });
}

/**
 * Zapis przepisu w telefonie. Wartości odżywcze są liczone z lokalnego katalogu,
 * a na serwer trafia jedno wywołanie save_recipe (z id nadanymi w telefonie).
 */
export async function saveRecipeLocal(householdId: string, input: RecipeInput): Promise<{ error?: string; id?: string }> {
  const parsed = recipeSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const r = parsed.data;
  const db = localDb();

  const ids = [...new Set(r.ingredients.map((i) => i.ingredient_id))];
  const found = ((await db.t("ingredients").bulkGet(ids)) as (Record<string, unknown> | undefined)[]).filter(
    (x): x is Record<string, unknown> => Boolean(x),
  );
  if (found.length !== ids.length) return { error: "Nie znaleziono części składników." };
  const byId = new Map((await withConversions(found)).map((i) => [i.id, i]));
  const nutrition = computeRecipeNutrition(
    r.ingredients.map((i) => {
      const ing = byId.get(i.ingredient_id)!;
      return {
        amount: i.amount,
        unit: i.unit,
        side: i.serve_with,
        ingredient: {
          name: ing.name,
          kcal: Number(ing.kcal),
          protein: Number(ing.protein),
          fat: Number(ing.fat),
          carbs: Number(ing.carbs),
          conversions: Object.fromEntries((ing.unit_conversions ?? []).map((c) => [c.unit, Number(c.grams)])),
        },
      };
    }),
    r.servings,
  );

  const previous = (await db.t("recipes").get(r.id)) as unknown as Recipe | undefined;
  const { ingredients, ...recipe } = r;
  const now = new Date().toISOString();
  const recipeRow = {
    ...recipe,
    household_id: householdId,
    notes: recipe.notes || null,
    source_url: recipe.source_url || null,
    photo_path: recipe.photo_path ?? null,
    kcal_per_serving: nutrition.perServing.kcal,
    protein_per_serving: nutrition.perServing.protein,
    fat_per_serving: nutrition.perServing.fat,
    carbs_per_serving: nutrition.perServing.carbs,
    total_grams: nutrition.totalGrams,
  };
  const ingredientRows = ingredients.map((i, position) => ({
    ...i,
    recipe_id: r.id,
    note: i.note || null,
    position,
    created_at: now,
    updated_at: now,
  }));

  await localRpc("save_recipe", { p_recipe: recipeRow, p_ingredients: ingredients }, ["recipes", "recipe_ingredients"], async () => {
    await db.t("recipes").put({ ...(previous ?? { created_at: now }), ...recipeRow, updated_at: now });
    const keep = new Set(ingredientRows.map((i) => i.id));
    const old = await db.t("recipe_ingredients").where("recipe_id").equals(r.id).toArray();
    await db.t("recipe_ingredients").bulkDelete(old.map((o) => String(o.id)).filter((id) => !keep.has(id)));
    await db.t("recipe_ingredients").bulkPut(ingredientRows);
  });

  // stare zdjęcie: usuwane od razu, jeśli jest internet (bez internetu zostaje w magazynie)
  if (previous?.photo_path && previous.photo_path !== recipeRow.photo_path) void removePhoto(previous.photo_path);
  return { id: r.id };
}

export async function deleteRecipeLocal(id: string) {
  const recipe = (await localDb().t("recipes").get(id)) as unknown as Recipe | undefined;
  await localDelete("recipes", { id });
  if (recipe?.photo_path) void removePhoto(recipe.photo_path);
}

async function removePhoto(path: string) {
  try {
    await createClient().storage.from(PHOTO_BUCKET).remove([path]);
  } catch {
    // brak internetu: zdjęcie zostaje, nie przeszkadza
  }
}

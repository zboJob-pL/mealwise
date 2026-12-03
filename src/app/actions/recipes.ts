"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { computeRecipeNutrition } from "@/lib/nutrition";
import { PHOTO_BUCKET } from "@/lib/recipes";
import { requireHousehold } from "@/lib/session";
import { DEPARTMENT_IDS } from "@/lib/departments";
import { UNITS } from "@/lib/units";
import type { Ingredient } from "@/lib/types";

const recipeSchema = z.object({
  id: z.uuid().optional(),
  name: z.string().trim().min(1, "Wpisz nazwę przepisu").max(120),
  servings: z.coerce.number().int().min(1).max(50),
  prep_minutes: z.coerce.number().int().min(1, "Podaj czas przygotowania").max(600),
  steps: z.array(z.string().trim().min(1).max(2000)).max(50),
  notes: z.string().max(4000).optional().default(""),
  photo_path: z.string().max(300).nullable().optional(),
  tags: z.array(z.string().trim().min(1).max(30)).max(20),
  source_url: z.union([z.url(), z.literal("")]).optional().default(""),
  fits_container: z.boolean(),
  shelf_life_days: z.coerce.number().int().min(1).max(3),
  meal_types: z.array(z.enum(["sniadanie", "obiad", "kolacja", "przekaska"])).min(1, "Wybierz typ posiłku"),
  ingredients: z
    .array(
      z.object({
        ingredient_id: z.uuid(),
        amount: z.coerce.number().positive("Ilość musi być większa od zera").max(100000),
        unit: z.string().min(1).max(20),
        note: z.string().max(200).optional().default(""),
        serve_with: z.boolean().optional().default(false),
      }),
    )
    .min(1, "Dodaj co najmniej jeden składnik")
    .max(60),
});

export type RecipeInput = z.input<typeof recipeSchema>;
export type SaveRecipeResult = { error?: string } | undefined;

export async function saveRecipe(input: RecipeInput): Promise<SaveRecipeResult> {
  const { supabase } = await requireHousehold();
  const parsed = recipeSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const r = parsed.data;

  // Wartości odżywcze liczone z katalogu w bazie, a nie z danych przesłanych przez przeglądarkę.
  const ids = [...new Set(r.ingredients.map((i) => i.ingredient_id))];
  const { data: rows, error: ingError } = await supabase
    .from("ingredients")
    .select("id, name, kcal, protein, fat, carbs, unit_conversions(unit, grams)")
    .in("id", ids);
  if (ingError || !rows || rows.length !== ids.length) return { error: "Nie znaleziono części składników." };

  const byId = new Map((rows as unknown as Ingredient[]).map((row) => [row.id, row]));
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

  let previousPhoto: string | null = null;
  if (r.id) {
    const { data: prev } = await supabase.from("recipes").select("photo_path").eq("id", r.id).maybeSingle();
    previousPhoto = prev?.photo_path ?? null;
  }

  const { ingredients, ...recipe } = r;
  const { data: id, error } = await supabase.rpc("save_recipe", {
    p_recipe: {
      ...recipe,
      photo_path: recipe.photo_path ?? null,
      kcal_per_serving: nutrition.perServing.kcal,
      protein_per_serving: nutrition.perServing.protein,
      fat_per_serving: nutrition.perServing.fat,
      carbs_per_serving: nutrition.perServing.carbs,
    },
    p_ingredients: ingredients,
  });
  if (error || !id) return { error: "Nie udało się zapisać przepisu." };
  await supabase.from("recipes").update({ total_grams: nutrition.totalGrams }).eq("id", id);

  if (previousPhoto && previousPhoto !== (recipe.photo_path ?? null)) {
    await supabase.storage.from(PHOTO_BUCKET).remove([previousPhoto]);
  }

  revalidatePath("/przepisy");
  redirect(`/przepisy/${id}`);
}

export async function deleteRecipe(formData: FormData) {
  const { supabase } = await requireHousehold();
  const id = String(formData.get("id"));
  const { data } = await supabase.from("recipes").delete().eq("id", id).select("photo_path").maybeSingle();
  if (data?.photo_path) await supabase.storage.from(PHOTO_BUCKET).remove([data.photo_path]);
  revalidatePath("/przepisy");
  redirect("/przepisy");
}

const ingredientSchema = z.object({
  name: z.string().trim().min(1, "Wpisz nazwę").max(80),
  department: z.enum(DEPARTMENT_IDS as [string, ...string[]]),
  default_unit: z.enum(UNITS),
  kcal: z.coerce.number().min(0).max(900),
  protein: z.coerce.number().min(0).max(100),
  fat: z.coerce.number().min(0).max(100),
  carbs: z.coerce.number().min(0).max(100),
  piece_grams: z.coerce.number().min(0).max(5000).optional(),
});

export type NewIngredientInput = z.input<typeof ingredientSchema>;

export async function createIngredient(
  input: NewIngredientInput,
): Promise<{ error?: string; ingredient?: Ingredient }> {
  const { supabase, household } = await requireHousehold();
  const parsed = ingredientSchema.safeParse(input);
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { piece_grams, ...data } = parsed.data;

  const { data: row, error } = await supabase
    .from("ingredients")
    .insert({ ...data, household_id: household.id, nutrition_source: "recznie" })
    .select("*")
    .single();
  if (error || !row) {
    return { error: error?.code === "23505" ? "Taki produkt już istnieje." : "Nie udało się dodać produktu." };
  }

  const conversions: { unit: string; grams: number }[] = [];
  if (piece_grams && piece_grams > 0 && !["g", "kg", "ml", "l"].includes(data.default_unit)) {
    await supabase.from("unit_conversions").insert({ ingredient_id: row.id, unit: data.default_unit, grams: piece_grams });
    conversions.push({ unit: data.default_unit, grams: piece_grams });
  }
  return { ingredient: { ...(row as Ingredient), unit_conversions: conversions } };
}

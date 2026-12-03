import { z } from "zod";
import { DEPARTMENT_IDS } from "@/lib/departments";
import { UNITS } from "@/lib/units";

export const recipeSchema = z.object({
  id: z.uuid(),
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
        id: z.uuid(),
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

export const ingredientSchema = z.object({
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

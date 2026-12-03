import "server-only";
import { notFound } from "next/navigation";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Recipe, RecipeIngredientRow } from "@/lib/types";

export async function loadRecipe(supabase: SupabaseClient, id: string) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [{ data: recipe }, { data: rows }] = await Promise.all([
    supabase.from("recipes").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("recipe_ingredients")
      .select("id, amount, unit, note, position, serve_with, ingredient:ingredients(*, unit_conversions(unit, grams))")
      .eq("recipe_id", id)
      .order("position"),
  ]);
  if (!recipe) notFound();
  return { recipe: recipe as Recipe, ingredients: (rows ?? []) as unknown as RecipeIngredientRow[] };
}

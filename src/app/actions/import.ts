"use server";
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import { fetchPage } from "@/lib/fetch-page";
import { findJsonLdRecipe, htmlToText, pageTitle } from "@/lib/recipe-extract";
import {
  importedRecipeSchema,
  importSystemPrompt,
  matchIngredients,
  MONTHLY_IMPORT_LIMIT,
  normalizeImport,
} from "@/lib/recipe-import";
import { requireHousehold } from "@/lib/session";
import type { Ingredient, Recipe, RecipeIngredientRow } from "@/lib/types";

const GRAM_UNITS = new Set(["g", "kg", "ml", "l"]);

export type ImportDraft = {
  recipe: Partial<Recipe>;
  ingredients: RecipeIngredientRow[];
  newIngredients: string[];
};

export type ImportResult = { error: string } | { draft: ImportDraft };

export async function importRecipeFromUrl(rawUrl: string): Promise<ImportResult> {
  const { supabase, household } = await requireHousehold();

  const url = z.url({ protocol: /^https?$/ }).safeParse(rawUrl.trim());
  if (!url.success) return { error: "Wklej pełny link do przepisu, zaczynający się od https://" };

  if (!process.env.ANTHROPIC_API_KEY) {
    return { error: "Import z linku nie jest jeszcze włączony (brak klucza ANTHROPIC_API_KEY na serwerze)." };
  }

  const monthStart = new Date();
  monthStart.setUTCDate(1);
  monthStart.setUTCHours(0, 0, 0, 0);
  const { count } = await supabase
    .from("ai_imports")
    .select("id", { count: "exact", head: true })
    .eq("household_id", household.id)
    .gte("created_at", monthStart.toISOString());
  if ((count ?? 0) >= MONTHLY_IMPORT_LIMIT) {
    return { error: `W tym miesiącu wykorzystano limit ${MONTHLY_IMPORT_LIMIT} importów. Dodaj przepis ręcznie.` };
  }

  const { data: log } = await supabase
    .from("ai_imports")
    .insert({ household_id: household.id, url: url.data })
    .select("id")
    .single();

  let page: { url: string; html: string };
  try {
    page = await fetchPage(url.data);
  } catch (e) {
    return { error: e instanceof Error ? e.message : "Nie udało się pobrać strony." };
  }

  const jsonLd = findJsonLdRecipe(page.html);
  const content = jsonLd
    ? `Dane schema.org/Recipe:\n${JSON.stringify(jsonLd).slice(0, 30_000)}\n\nTekst strony:\n${htmlToText(page.html, 10_000)}`
    : `Tytuł: ${pageTitle(page.html)}\n\n${htmlToText(page.html)}`;

  const { data: catalogRows } = await supabase
    .from("ingredients")
    .select("*, unit_conversions(unit, grams)")
    .or(`household_id.is.null,household_id.eq.${household.id}`)
    .order("name");
  const catalog = (catalogRows ?? []) as Ingredient[];

  let parsed;
  try {
    const client = new Anthropic();
    const message = await client.beta.messages.parse({
      model: "claude-opus-5-5",
      max_tokens: 16000,
      thinking: { type: "adaptive" },
      // Gdy model główny odmówi, API samo powtarza zapytanie na modelu zapasowym.
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      system: importSystemPrompt(catalog),
      messages: [{ role: "user", content: `<strona adres="${page.url}">\n${content}\n</strona>` }],
      output_config: { format: betaZodOutputFormat(importedRecipeSchema) },
    });
    if (message.stop_reason === "refusal") return { error: "Nie udało się odczytać przepisu z tej strony." };
    parsed = message.parsed_output;
  } catch (e) {
    console.error("Import AI nie powiódł się", e);
    return { error: "Usługa AI nie odpowiedziała. Spróbuj za chwilę." };
  }
  if (!parsed || !parsed.is_recipe || parsed.ingredients.length === 0) {
    return { error: "Na tej stronie nie znalazłem przepisu." };
  }
  const draft = normalizeImport(parsed);

  // Brakujące produkty dodajemy do produktów gospodarstwa (z wartościami od AI).
  const rows: RecipeIngredientRow[] = [];
  const newIngredients: string[] = [];
  for (const [position, { item, match }] of matchIngredients(draft.ingredients, catalog).entries()) {
    let ingredient = match;
    if (!ingredient) {
      const { data: created } = await supabase
        .from("ingredients")
        .insert({
          household_id: household.id,
          name: item.name,
          department: item.department,
          default_unit: item.unit,
          kcal: item.kcal_per_100g,
          protein: item.protein_per_100g,
          fat: item.fat_per_100g,
          carbs: item.carbs_per_100g,
          nutrition_source: "ai",
        })
        .select("*")
        .single();
      if (!created) continue;
      ingredient = { ...(created as Ingredient), unit_conversions: [] };
      newIngredients.push(item.name);
    }
    const conversions = ingredient.unit_conversions ?? [];
    if (
      !GRAM_UNITS.has(item.unit) &&
      item.grams_per_unit > 0 &&
      ingredient.household_id === household.id &&
      !conversions.some((c) => c.unit === item.unit)
    ) {
      const { error } = await supabase
        .from("unit_conversions")
        .insert({ ingredient_id: ingredient.id, unit: item.unit, grams: item.grams_per_unit });
      if (!error) ingredient = { ...ingredient, unit_conversions: [...conversions, { unit: item.unit, grams: item.grams_per_unit }] };
    }
    rows.push({ id: crypto.randomUUID(), amount: item.amount, unit: item.unit, note: item.note || null, position, ingredient });
  }

  if (log) await supabase.from("ai_imports").update({ ok: true }).eq("id", log.id);

  return {
    draft: {
      recipe: {
        name: draft.name,
        servings: draft.servings,
        prep_minutes: draft.prep_minutes,
        steps: draft.steps,
        tags: draft.tags,
        source_url: page.url,
        fits_container: draft.fits_container,
        shelf_life_days: draft.shelf_life_days,
        meal_types: draft.meal_types,
      },
      ingredients: rows,
      newIngredients,
    },
  };
}

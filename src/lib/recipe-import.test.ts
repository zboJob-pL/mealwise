import { describe, expect, it } from "vitest";
import { importSystemPrompt, matchIngredients, nameKey, normalizeImport, type ImportedRecipe } from "./recipe-import";

const ing = (name: string, extra: Partial<ImportedRecipe["ingredients"][number]> = {}) => ({
  name, amount: 200, unit: "g" as const, note: "", department: "inne",
  kcal_per_100g: 100, protein_per_100g: 10, fat_per_100g: 5, carbs_per_100g: 3, grams_per_unit: 1, ...extra,
});

const base: ImportedRecipe = {
  is_recipe: true, name: "  Curry  ", servings: 0, prep_minutes: 900, steps: ["1. Pokrój", " ", "2) Smaż"],
  tags: ["#Wege", "wege", "Ostre"], fits_container: true, shelf_life_days: 5, meal_types: [],
  ingredients: [ing("Cebula", { amount: -3, kcal_per_100g: 5000 }), ing("cebula"), ing("Ryż")],
};

describe("normalizeImport", () => {
  it("przycina wartości do zakresów formularza", () => {
    const r = normalizeImport(base);
    expect(r.name).toBe("Curry");
    expect(r.servings).toBe(1);
    expect(r.prep_minutes).toBe(600);
    expect(r.shelf_life_days).toBe(3);
    expect(r.steps).toEqual(["Pokrój", "Smaż"]);
    expect(r.tags).toEqual(["wege", "ostre"]);
    expect(r.meal_types).toEqual(["obiad", "kolacja"]);
    expect(r.ingredients.map((i) => i.name)).toEqual(["Cebula", "Ryż"]);
    expect(r.ingredients[0].amount).toBeGreaterThan(0);
    expect(r.ingredients[0].kcal_per_100g).toBe(900);
  });
});

describe("matchIngredients", () => {
  it("dopasowuje nazwy bez wielkości liter i polskich znaków", () => {
    expect(nameKey("  Łosoś  Wędzony ")).toBe("losos wedzony");
    const res = matchIngredients([ing("łosoś"), ing("tofu")], [{ name: "Łosoś" }]);
    expect(res[0].match).toEqual({ name: "Łosoś" });
    expect(res[1].match).toBeNull();
  });
});

it("prompt zawiera katalog z jednostkami", () => {
  const p = importSystemPrompt([{ name: "cebula", unit_conversions: [{ unit: "szt." }] }, { name: "ryż" }]);
  expect(p).toContain("cebula [szt.]; ryż");
});

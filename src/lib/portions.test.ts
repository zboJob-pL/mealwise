import { describe, expect, it } from "vitest";
import { planDay, type DayMeal } from "./portions";
import { computeTargets, effectiveTargets, type NutritionProfile } from "./targets";

const profile = (o: Partial<NutritionProfile>): NutritionProfile => ({
  sex: "m", birth_year: 1990, height_cm: 180, weight_kg: 80, activity: 1.4,
  training_from: null, training_to: null,
  kcal_override: null, protein_override: null, fat_override: null, carbs_override: null,
  ...o,
});

describe("computeTargets", () => {
  it("liczy Mifflina-St Jeora", () => {
    // BMR = 800 + 1125 - 180 + 5 = 1750; ×1,4 = 2450
    expect(computeTargets(profile({}), "2026-12-07")).toEqual({ kcal: 2450, protein: 96, fat: 82, carbs: 332 });
  });
  it("tryb treningowy podnosi białko i kcal w zakresie dat", () => {
    const p = profile({ training_from: "2026-12-01", training_to: "2026-12-31" });
    expect(computeTargets(p, "2026-12-07")!.protein).toBe(144);
    expect(computeTargets(p, "2026-12-07")!.kcal).toBe(2570);
    expect(computeTargets(p, "2027-01-02")!.protein).toBe(96);
  });
  it("brak danych = brak celu, chyba że jest ręczny kcal", () => {
    expect(effectiveTargets(profile({ sex: null }), "2026-12-07")).toBeNull();
    expect(effectiveTargets(profile({ sex: null, kcal_override: 2000 }), "2026-12-07")!.kcal).toBe(2000);
  });
});

const meals: DayMeal[] = [
  { slot: "sniadanie", recipeId: "s", name: "Owsianka", kcal: 400, protein: 20, fat: 10, carbs: 60, servingGrams: 300 },
  { slot: "obiad", recipeId: "o", name: "Curry", kcal: 600, protein: 40, fat: 20, carbs: 60, servingGrams: 450 },
  { slot: "kolacja", recipeId: "k", name: "Makaron", kcal: 600, protein: 30, fat: 20, carbs: 70, servingGrams: 400 },
];
const skyr = { id: "skyr", name: "Skyr naturalny", amount: "150 g", kcal: 95, protein: 17 };

describe("planDay", () => {
  it("skaluje porcje do celu kcal każdej osoby", () => {
    const [k, a] = planDay(
      meals,
      [
        { id: "k", name: "Krzysiek", targets: { kcal: 2400, protein: 90, fat: 80, carbs: 300 } },
        { id: "a", name: "Ania", targets: { kcal: 1600, protein: 70, fat: 55, carbs: 190 } },
      ],
      [skyr],
    );
    expect(k.factor).toBe(1.5);
    expect(k.meals[1].grams).toBe(680);
    expect(a.factor).toBe(1);
    expect(a.snacks).toEqual([]);
  });

  it("dobiera przekąski, gdy brakuje białka", () => {
    const [k] = planDay(meals, [{ id: "k", name: "K", targets: { kcal: 2400, protein: 160, fat: 80, carbs: 250 } }], [skyr]);
    expect(k.snacks.length).toBeGreaterThan(0);
    expect(k.total.protein).toBeGreaterThan(160 - 10);
    expect(Math.abs(k.total.kcal - 2400)).toBeLessThan(150);
  });

  it("osoba bez profilu dostaje standardową porcję", () => {
    const [x] = planDay(meals, [{ id: "x", name: "Zosia", targets: null }], [skyr]);
    expect(x.factor).toBe(1);
    expect(x.meals[0].grams).toBe(300);
  });
});

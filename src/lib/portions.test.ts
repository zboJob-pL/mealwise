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
  const members = [
    { id: "k", name: "Krzysiek", targets: { kcal: 2400, protein: 90, fat: 80, carbs: 300 } },
    { id: "a", name: "Ania", targets: { kcal: 1600, protein: 70, fat: 55, carbs: 190 } },
  ];
  const bar = { id: "bar", name: "Kanapka z masłem orzechowym", amount: "1 szt.", kcal: 350, protein: 12 };

  it("wszyscy jedzą te same porcje", () => {
    const [k, a] = planDay(meals, members, [skyr, bar]);
    expect(k.meals).toEqual(a.meals);
    expect(k.meals[1].grams).toBe(450);
    expect(k.factor).toBe(1);
  });

  it("najwyżej jedna przekąska dziennie, a kto ma cel blisko planu, nie dostaje nic", () => {
    const [k, a] = planDay(meals, members, [skyr, bar]);
    expect(a.snacks).toEqual([]);
    // brakuje 800 kcal: jedna przekąska najbliższa brakowi, reszta niedoboru zostaje
    expect(k.snacks).toEqual([bar]);
    expect(k.total.kcal).toBe(1950);
  });

  it("gdy brakuje białka, przekąska jest białkowa", () => {
    const [k] = planDay(meals, [{ id: "k", name: "K", targets: { kcal: 2000, protein: 130, fat: 80, carbs: 250 } }], [skyr, bar]);
    expect(k.snacks).toEqual([skyr]);
    expect(k.total.protein).toBe(107);
  });

  it("przekąska nie przekracza mocno celu kcal", () => {
    const [k] = planDay(meals, [{ id: "k", name: "K", targets: { kcal: 1800, protein: 90, fat: 80, carbs: 250 } }], [bar]);
    expect(k.snacks).toEqual([]);
  });

  it("osoba bez profilu dostaje tę samą porcję bez przekąsek", () => {
    const [x] = planDay(meals, [{ id: "x", name: "Zosia", targets: null }], [skyr]);
    expect(x.meals[0].grams).toBe(300);
    expect(x.snacks).toEqual([]);
  });
});

describe("kilka przekąsek dziennie", () => {
  const meal = { slot: "obiad", recipeId: "r", name: "Obiad", kcal: 1400, protein: 70, fat: 0, carbs: 0, servingGrams: 400 };
  const skyr = { id: "s", name: "Skyr", amount: "150 g", kcal: 95, protein: 17 };
  const bar = { id: "b", name: "Baton", amount: "1 szt.", kcal: 250, protein: 10 };
  const apple = { id: "a", name: "Jabłko", amount: "1 szt.", kcal: 80, protein: 0 };
  const member = { id: "k", name: "K", targets: { kcal: 2000, protein: 100, fat: 0, carbs: 0 } };

  it("dobiera różne przekąski, najwyżej tyle, ile ustawiono", () => {
    const [k] = planDay([meal], [member], [skyr, bar, apple], 3);
    expect(k.snacks.length).toBeLessThanOrEqual(3);
    expect(new Set(k.snacks.map((s) => s.id)).size).toBe(k.snacks.length);
    expect(k.snacks[0]).toBe(skyr);
  });

  it("0 przekąsek w ustawieniach = bez przekąsek", () => {
    const [k] = planDay([meal], [member], [skyr, bar], 0);
    expect(k.snacks).toEqual([]);
  });
});

describe("porcje na osobę", () => {
  it("każdy może zjeść inną liczbę porcji", () => {
    const m = { ...meals[1], servingsFor: (id: string) => (id === "k" ? 1.5 : 1) };
    const [k, a] = planDay([m], [{ id: "k", name: "K", targets: null }, { id: "a", name: "A", targets: null }], []);
    expect(k.meals[0]).toMatchObject({ servings: 1.5, grams: 680, kcal: 900, protein: 60 });
    expect(a.meals[0]).toMatchObject({ servings: 1, grams: 450, kcal: 600 });
    expect(k.total.kcal).toBe(900);
  });
});

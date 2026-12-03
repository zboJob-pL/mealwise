import { describe, expect, it } from "vitest";
import { computeRecipeNutrition } from "./nutrition";
import { toGrams } from "./units";

const chicken = { name: "Pierś z kurczaka", kcal: 120, protein: 22.5, fat: 2.6, carbs: 0, conversions: {} };
const onion = { name: "Cebula", kcal: 40, protein: 1.1, fat: 0.1, carbs: 9.3, conversions: { "szt.": 110 } };
const oil = { name: "Oliwa", kcal: 884, protein: 0, fat: 100, carbs: 0, conversions: { łyżka: 13 } };

describe("toGrams", () => {
  it("przelicza jednostki ogólne", () => {
    expect(toGrams(2, "kg")).toBe(2000);
    expect(toGrams(1, "łyżeczka")).toBe(5);
    expect(toGrams(250, "ml")).toBe(250);
  });
  it("woli przelicznik produktu", () => {
    expect(toGrams(2, "szt.", onion.conversions)).toBe(220);
    expect(toGrams(1, "łyżka", oil.conversions)).toBe(13);
  });
  it("zwraca null bez przelicznika", () => {
    expect(toGrams(1, "szt.")).toBeNull();
    expect(toGrams(0, "g")).toBeNull();
  });
});

describe("computeRecipeNutrition", () => {
  it("liczy wartości na porcję", () => {
    const r = computeRecipeNutrition(
      [
        { amount: 500, unit: "g", ingredient: chicken },
        { amount: 1, unit: "szt.", ingredient: onion },
        { amount: 2, unit: "łyżka", ingredient: oil },
      ],
      2,
    );
    // 600 + 44 + 229.84 = 873.84 kcal / 2
    expect(r.perServing.kcal).toBe(437);
    expect(r.perServing.protein).toBe(56.9);
    expect(r.unconverted).toEqual([]);
  });
  it("zgłasza składniki bez przelicznika", () => {
    const r = computeRecipeNutrition([{ amount: 1, unit: "puszka", ingredient: chicken }], 1);
    expect(r.unconverted).toEqual(["Pierś z kurczaka"]);
    expect(r.perServing.kcal).toBe(0);
  });
});

describe("dodatki do wyboru", () => {
  it("nie wliczają się do porcji przepisu", () => {
    const ing = { name: "Mąka", kcal: 350, protein: 10, fat: 1, carbs: 75, conversions: {} };
    const twarog = { name: "Twaróg", kcal: 133, protein: 18, fat: 5, carbs: 4, conversions: {} };
    const r = computeRecipeNutrition(
      [
        { amount: 200, unit: "g", ingredient: ing },
        { amount: 200, unit: "g", ingredient: twarog, side: true },
      ],
      2,
    );
    expect(r.perServing.kcal).toBe(350);
    expect(r.totalGrams).toBe(200);
  });
});

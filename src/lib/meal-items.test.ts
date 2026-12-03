import { describe, expect, it } from "vitest";
import { amountLabel, chosenSide, resolveItem, sideOptions, snackOptions, type FoodIngredient, type FoodRecipe } from "./meal-items";
import { itemsTotal } from "./plan-view";

const serek: FoodIngredient = {
  id: "serek",
  name: "Serek wiejski",
  default_unit: "szt.",
  kcal: 98,
  protein: 11,
  fat: 4.5,
  carbs: 3.4,
  conversions: { "szt.": 200 },
  snack_amount: 1,
};
const dzem: FoodIngredient = { id: "dzem", name: "Dżem", default_unit: "g", kcal: 250, protein: 0, fat: 0, carbs: 60, conversions: {}, snack_amount: null };
const twarog: FoodIngredient = { id: "twarog", name: "Twaróg", default_unit: "g", kcal: 133, protein: 18, fat: 4.7, carbs: 3.7, conversions: {}, snack_amount: 150 };
const tiramisu: FoodRecipe = {
  id: "tir",
  name: "Fit tiramisu",
  kcal_per_serving: 300,
  protein_per_serving: 25,
  fat_per_serving: 5,
  carbs_per_serving: 30,
  meal_types: ["przekaska"],
  tags: [],
};
const ingredients = new Map([serek, dzem, twarog].map((i) => [i.id, i]));
const recipes = new Map([[tiramisu.id, tiramisu]]);

describe("rzeczy w posiłkach", () => {
  it("produkt na sztuki liczy kcal z wagi sztuki", () => {
    const item = resolveItem(
      { id: "1", date: "2026-12-05", slot: "sniadanie", position: 0, member_id: null, ingredient_id: "serek", recipe_id: null, amount: 1, unit: "szt.", auto: false },
      ingredients,
      recipes,
    )!;
    expect(item.label).toBe("1 szt.");
    expect(Math.round(item.macros.kcal)).toBe(196);
    expect(item.macros.protein).toBe(22);
  });

  it("przepis jako dodatek liczy porcje", () => {
    const item = resolveItem(
      { id: "2", date: "2026-12-05", slot: "przekaska", position: 0, member_id: "k", ingredient_id: null, recipe_id: "tir", amount: 2, unit: "porcja", auto: true },
      ingredients,
      recipes,
    )!;
    expect(item.label).toBe("2 porcje");
    expect(item.macros.kcal).toBe(600);
    expect(itemsTotal([item], "k").kcal).toBe(600);
    expect(itemsTotal([item], "a").kcal).toBe(0);
  });

  it("przekąski: przepisy z typem przekąska i produkty z porcją", () => {
    const opts = snackOptions([tiramisu], [serek, dzem, twarog]);
    expect(opts.map((o) => o.name)).toEqual(["Fit tiramisu", "Serek wiejski", "Twaróg"]);
    expect(opts.find((o) => o.id === "twarog")).toMatchObject({ amount: 150, unit: "g", label: "150 g", kcal: 200, protein: 27 });
  });

  it("dodatek do wyboru: domyślny pierwszy, ilość na porcję", () => {
    const sides = sideOptions(
      [
        { ingredient_id: "dzem", amount: 100, unit: "g", position: 3 },
        { ingredient_id: "twarog", amount: 200, unit: "g", position: 2 },
      ],
      2,
      ingredients,
    );
    expect(sides.map((s) => s.name)).toEqual(["Twaróg", "Dżem"]);
    expect(sides[0].label).toBe("100 g");
    expect(chosenSide(sides, null)!.name).toBe("Twaróg");
    expect(chosenSide(sides, "dzem")!.macros.kcal).toBe(125);
    expect(chosenSide(sides, "usuniety")!.name).toBe("Twaróg");
  });

  it("odmiana porcji", () => {
    expect(amountLabel(1, "porcja")).toBe("1 porcja");
    expect(amountLabel(5, "porcja")).toBe("5 porcji");
    expect(amountLabel(0.5, "porcja")).toBe("0,5 porcji");
  });
});

import { describe, expect, it } from "vitest";
import { buildShoppingList, type ShoppingIngredient } from "./shopping";

const onion: ShoppingIngredient = { id: "o", name: "Cebula", department: "warzywa_owoce", default_unit: "szt.", conversions: { "szt.": 110 } };
const rice: ShoppingIngredient = { id: "r", name: "Ryż biały", department: "suche", default_unit: "g", conversions: {} };
const milk: ShoppingIngredient = { id: "m", name: "Mleko", department: "nabial", default_unit: "ml", conversions: {} };
const paste: ShoppingIngredient = { id: "p", name: "Pasta curry", department: "suche", default_unit: "g", conversions: {} };

describe("buildShoppingList", () => {
  it("sumuje ilości z wielu posiłków i skaluje do liczby osób", () => {
    const curry = {
      servings: 4,
      ingredients: [
        { amount: 1, unit: "szt.", ingredient: onion },
        { amount: 300, unit: "g", ingredient: rice },
        { amount: 1, unit: "opak.", ingredient: paste },
      ],
    };
    const soup = { servings: 2, ingredients: [{ amount: 100, unit: "g", ingredient: onion }, { amount: 0.6, unit: "l", ingredient: milk }] };
    // 3 posiłki curry + 1 zupa, 2 osoby
    const list = buildShoppingList([curry, curry, curry, soup], 2);
    const byName = Object.fromEntries(list.map((l) => [l.name, l.quantity]));
    // cebula: 3 × 0,5 szt. (55 g) + 100 g = 265 g ≈ 2,4 szt. → 2,5 szt.
    expect(byName["Cebula"]).toBe("2,5 szt.");
    expect(byName["Ryż biały"]).toBe("450 g");
    expect(byName["Mleko"]).toBe("600 ml");
    // brak przelicznika: osobno w swojej jednostce
    expect(byName["Pasta curry"]).toBe("1,5 opak.");
  });

  it("pokazuje kilogramy i mieszane jednostki", () => {
    const r = { servings: 1, ingredients: [{ amount: 1.2, unit: "kg", ingredient: rice }, { amount: 1, unit: "puszka", ingredient: rice }] };
    expect(buildShoppingList([r], 1)[0].quantity).toBe("1,2 kg + 1 puszka");
  });
});

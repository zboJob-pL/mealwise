import { describe, expect, it } from "vitest";
import { buildShoppingList, packageQuantity, type ShoppingIngredient } from "./shopping";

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

describe("opakowania i spiżarnia", () => {
  const passata: ShoppingIngredient = { id: "pa", name: "Passata", department: "suche", default_unit: "g", conversions: {}, package_g: 700, package_label: "700 g" };
  const milk1l: ShoppingIngredient = { ...milk, package_g: 1000, package_label: "1 l" };
  const oil: ShoppingIngredient = { id: "ol", name: "Oliwa", department: "suche", default_unit: "łyżka", conversions: {}, pantry: true, package_g: 460, package_label: "500 ml" };

  it("zaokrągla w górę do całych opakowań i pokazuje, ile trzeba", () => {
    const r = {
      servings: 1,
      ingredients: [
        { amount: 1000, unit: "g", ingredient: passata },
        { amount: 150, unit: "ml", ingredient: milk1l },
      ],
    };
    const list = Object.fromEntries(buildShoppingList([r], 1).map((l) => [l.name, l]));
    expect(list["Passata"].quantity).toBe("2 × 700 g");
    expect(list["Passata"].need).toBe("1 kg");
    expect(list["Mleko"].quantity).toBe("1 × 1 l");
    expect(list["Mleko"].need).toBe("150 ml");
    expect(list["Mleko"].need_g).toBe(150);
  });

  it("nie dokłada opakowania przez drobną nadwyżkę", () => {
    expect(packageQuantity(720, passata)).toBe("1 × 700 g");
    expect(packageQuantity(760, passata)).toBe("2 × 700 g");
  });

  it("oznacza produkty zwykle trzymane w domu", () => {
    const r = { servings: 1, ingredients: [{ amount: 2, unit: "łyżka", ingredient: oil }] };
    const [line] = buildShoppingList([r], 1);
    expect(line.pantry).toBe(true);
    expect(line.quantity).toBe("1 × 500 ml");
    expect(line.need).toBe("2 łyżki");
  });
});

describe("odmiana jednostek", () => {
  it("odmienia po polsku", async () => {
    const { unitFor } = await import("./units");
    expect([1, 2, 5, 12, 22, 1.5].map((n) => unitFor(n, "łyżka"))).toEqual(["łyżka", "łyżki", "łyżek", "łyżek", "łyżki", "łyżki"]);
    expect(unitFor(3, "ząbek")).toBe("ząbki");
    expect(unitFor(3, "g")).toBe("g");
  });
});

describe("ułamek przepisu", () => {
  it("porcja tylko dla jednej osoby z przepisu na 4", () => {
    const ing = { id: "m", name: "Mąka", department: "suche", default_unit: "g", conversions: {} };
    // 1 porcja z 4, dla 1 z 2 osób: servings = 4 × 2 / 1
    const [line] = buildShoppingList([{ servings: 8, ingredients: [{ amount: 400, unit: "g", ingredient: ing }] }], 2);
    expect(line.quantity).toBe("100 g");
  });
});

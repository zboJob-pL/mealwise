import { describe, expect, it } from "vitest";
import { normalizeOffProduct, offDisplayName } from "./off";

describe("Open Food Facts", () => {
  it("bierze polską nazwę, markę i wartości na 100 g", () => {
    const p = normalizeOffProduct({
      code: "5900820000011",
      product_name: "Protein bar",
      product_name_pl: "Baton proteinowy kakaowy",
      brands: "Grizly, Inne",
      quantity: "45 g",
      serving_quantity: "45",
      nutriments: { "energy-kcal_100g": 399.6, proteins_100g: 22.04, fat_100g: "15,3", carbohydrates_100g: 40 },
    })!;
    expect(p).toMatchObject({ name: "Baton proteinowy kakaowy", brand: "Grizly", kcal: 400, protein: 22, fat: 15.3, servingGrams: 45 });
    expect(offDisplayName(p)).toBe("Baton proteinowy kakaowy (Grizly)");
  });

  it("liczy kcal z kJ i pomija produkty bez wartości", () => {
    expect(normalizeOffProduct({ product_name: "Skyr", brands: ["Piątnica"], nutriments: { "energy-kj_100g": 268 } })).toMatchObject({
      kcal: 64,
      brand: "Piątnica",
      servingGrams: null,
    });
    expect(normalizeOffProduct({ product_name: "Bez etykiety", nutriments: {} })).toBeNull();
    expect(normalizeOffProduct({ nutriments: { "energy-kcal_100g": 100 } })).toBeNull();
  });
});

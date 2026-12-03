import { describe, expect, it } from "vitest";
import { foodEmoji, foodTint } from "./food-visual";

describe("foodEmoji", () => {
  it("dobiera emoji po nazwie i tagach", () => {
    expect(foodEmoji("Spaghetti bolognese")).toBe("🍝");
    expect(foodEmoji("Kurczak curry z ryżem")).toBe("🍛");
    expect(foodEmoji("Fit tiramisu w słoikach")).toBe("🍰");
    expect(foodEmoji("Sałatka z wędzonym pstrągiem")).toBe("🥗");
    expect(foodEmoji("Coś", ["ryba"])).toBe("🐟");
    expect(foodEmoji("Nieznane danie")).toBe("🍽️");
  });
  it("ten sam kolor dla tej samej nazwy", () => {
    expect(foodTint("Naleśniki")).toBe(foodTint("Naleśniki"));
  });
});

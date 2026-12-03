import { describe, expect, it } from "vitest";
import { PackageTracker, generatePlan, ratingFactor, suggestAlternatives, type PlannerRecipe } from "./planner";

const r = (id: string, o: Partial<PlannerRecipe> = {}): PlannerRecipe => ({
  id,
  name: id,
  fitsContainer: true,
  shelfLifeDays: 3,
  prepMinutes: 20,
  mealTypes: ["obiad", "kolacja"],
  ingredientIds: [],
  ...o,
});

const recipes = [
  ...["a", "b", "c", "d", "e", "f", "g"].map((id) => r(id)),
  r("dom1", { fitsContainer: false, mealTypes: ["kolacja"] }),
  r("dom2", { fitsContainer: false, mealTypes: ["kolacja"], shelfLifeDays: 2 }),
  r("sn1", { mealTypes: ["sniadanie"], fitsContainer: false, shelfLifeDays: 1 }),
  r("sn2", { mealTypes: ["sniadanie"], fitsContainer: false, shelfLifeDays: 1 }),
];
const base = { startDate: "2026-12-07", days: 7, cookEveryDays: 3, maxPrepMinutes: 30, recipes, seed: 42 };

describe("generatePlan", () => {
  it("wypełnia wszystkie sloty i ustawia sesje co 3 dni", () => {
    const plan = generatePlan(base);
    expect(plan.entries).toHaveLength(21);
    expect(plan.sessions).toEqual(["2026-12-07", "2026-12-10", "2026-12-13"]);
    expect(plan.warnings).toEqual([]);
  });

  it("jest deterministyczny dla ziarna i różny dla innego", () => {
    const a = generatePlan(base).entries.map((e) => e.recipeId).join();
    expect(generatePlan(base).entries.map((e) => e.recipeId).join()).toBe(a);
    const others = [1, 2, 3, 4, 5].map((seed) => generatePlan({ ...base, seed }).entries.map((e) => e.recipeId).join());
    expect(others.some((o) => o !== a)).toBe(true);
  });

  it("obiad tylko z dań do pojemnika, trwałość respektowana", () => {
    for (let seed = 1; seed < 30; seed++) {
      const plan = generatePlan({ ...base, seed });
      for (const e of plan.entries) {
        const rec = recipes.find((x) => x.id === e.recipeId)!;
        if (e.slot === "obiad") expect(rec.fitsContainer).toBe(true);
        if (e.cookDate) {
          const age = (Date.parse(e.date) - Date.parse(e.cookDate)) / 86400000;
          expect(rec.shelfLifeDays).toBeGreaterThan(age);
        }
      }
    }
  });

  it("danie z sesji najwyżej 3 razy w tygodniu", () => {
    for (let seed = 1; seed < 30; seed++) {
      const plan = generatePlan({ ...base, seed });
      const counts = new Map<string, number>();
      plan.entries.filter((e) => e.slot !== "sniadanie").forEach((e) => counts.set(e.recipeId, (counts.get(e.recipeId) ?? 0) + 1));
      for (const c of counts.values()) expect(c).toBeLessThanOrEqual(3);
    }
  });

  it("zachowuje zablokowane wpisy", () => {
    const locked = [{ date: "2026-12-08", slot: "obiad" as const, recipeId: "g", cookDate: "2026-12-07" }];
    const plan = generatePlan({ ...base, locked });
    expect(plan.entries.filter((e) => e.date === "2026-12-08" && e.slot === "obiad")).toEqual(locked);
  });

  it("unika dań z poprzedniego tygodnia", () => {
    const history = ["a", "b", "c"].map((recipeId) => ({ recipeId, date: "2026-12-02" }));
    let fromHistory = 0;
    let total = 0;
    for (let seed = 1; seed < 40; seed++) {
      const plan = generatePlan({ ...base, seed, history });
      plan.entries.filter((e) => e.slot === "obiad").forEach((e) => {
        total++;
        if (["a", "b", "c"].includes(e.recipeId)) fromHistory++;
      });
    }
    expect(fromHistory / total).toBeLessThan(0.25);
  });

  it("ostrzega, gdy brakuje dań do pojemnika", () => {
    const plan = generatePlan({ ...base, recipes: recipes.filter((x) => !x.fitsContainer) });
    expect(plan.warnings.join()).toContain("obiad do pracy");
  });
});

describe("suggestAlternatives", () => {
  it("proponuje 3 dania, które wytrzymają do końca sesji", () => {
    const alts = suggestAlternatives({
      recipes,
      slot: "kolacja",
      dates: ["2026-12-07", "2026-12-08", "2026-12-09"],
      cookDate: "2026-12-07",
      exclude: ["a"],
      planRecipeIds: ["b"],
      maxPrepMinutes: 30,
    });
    expect(alts).toHaveLength(3);
    expect(alts.map((x) => x.id)).not.toContain("dom2");
    expect(alts.map((x) => x.id)).not.toContain("a");
  });
});

describe("resztki z opakowań", () => {
  it("liczy resztę opakowania i jej świeżość", () => {
    const t = new PackageTracker({ smietana: 400 });
    const sos = r("sos", { gramsPerServing: { smietana: 50 } });
    t.consume(sos, 4, "2026-12-07"); // 200 g z 400 g
    expect(t.remaining("2026-12-08")).toEqual([{ ingredientId: "smietana", grams: 200 }]);
    expect(t.usage(sos, 4, "2026-12-09")).toBe(0.5);
    expect(t.usage(sos, 4, "2026-12-20")).toBe(0); // po kilku dniach już nie
  });

  it("planer woli dania, które zużyją resztkę", () => {
    const withCream = (id: string) => r(id, { gramsPerServing: { smietana: 50 } });
    const plain = ["p1", "p2", "p3", "p4", "p5", "p6"].map((id) => r(id, { gramsPerServing: { makaron: 100 } }));
    const pool = [withCream("k1"), withCream("k2"), ...plain];
    let withLeftovers = 0;
    let without = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const input = { startDate: "2026-12-07", days: 6, cookEveryDays: 3, maxPrepMinutes: 30, recipes: pool, seed, eaters: 2 };
      const count = (plan: ReturnType<typeof generatePlan>) =>
        plan.entries.filter((e) => e.recipeId.startsWith("k")).length;
      withLeftovers += count(generatePlan({ ...input, packages: { smietana: 400 } }));
      without += count(generatePlan(input));
    }
    expect(withLeftovers).toBeGreaterThan(without);
  });
});

describe("ratingFactor", () => {
  it("lubiane częściej, nielubiane rzadko", () => {
    expect(ratingFactor({})).toBe(1);
    expect(ratingFactor({ liked: 1 })).toBeCloseTo(1.3);
    expect(ratingFactor({ liked: 5 })).toBeCloseTo(1.6);
    expect(ratingFactor({ liked: 1, disliked: 1 })).toBeCloseTo(0.3);
  });
});

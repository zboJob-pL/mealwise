// Synchronizacja i zapisy offline na prawdziwym Dexie (fake-indexeddb) z udawanym Supabase.
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Row } from "./db";

type Result = { data?: unknown; error: { message: string; code?: string } | null };
const server = {
  calls: [] as { kind: string; table?: string; name?: string; payload?: unknown }[],
  pull: { server_time: "2026-12-04T10:00:00Z", deleted: [] } as Record<string, unknown>,
  respond: (() => ({ error: null })) as (call: { kind: string; table?: string; name?: string }) => Result | Promise<Result>,
};

async function answer(call: { kind: string; table?: string; name?: string; payload?: unknown }): Promise<Result> {
  server.calls.push(call);
  if (call.name === "sync_pull") return { data: server.pull, error: null };
  return server.respond(call);
}

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    rpc: (name: string, args: unknown) => answer({ kind: "rpc", name, payload: args }),
    from: (table: string) => ({
      insert: (data: unknown) => answer({ kind: "insert", table, payload: data }),
      update: (data: unknown) => ({ match: () => answer({ kind: "update", table, payload: data }) }),
      delete: () => ({ match: (key: unknown) => answer({ kind: "delete", table, payload: key }) }),
    }),
    storage: { from: () => ({ remove: async () => ({ error: null }) }) },
  }),
}));

// w Node navigator.onLine nie istnieje; w przeglądarce telefon jest tu „online”
Object.defineProperty(globalThis.navigator, "onLine", { value: true, configurable: true });

const { localDb } = await import("./db");
const sync = await import("./sync");
const { saveRecipeLocal } = await import("./recipes");
const shopping = await import("./shopping");
const dates = await import("@/lib/dates");

const H = "11111111-1111-4111-8111-111111111111";
const uuid = () => crypto.randomUUID();

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  await sync.clearLocal();
  server.calls = [];
  server.pull = { server_time: "2026-12-04T10:00:00Z", deleted: [] };
  server.respond = () => ({ error: null });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("kolejka zmian", () => {
  it("zapis trafia od razu do telefonu i do kolejki, a po synchronizacji na serwer", async () => {
    const id = uuid();
    await sync.localInsert("ingredients", { id, household_id: H, name: "Skyr" });
    const db = localDb();
    expect(await db.t("ingredients").get(id)).toMatchObject({ name: "Skyr" });
    expect(await db.outbox.count()).toBe(1);
    expect(sync.getSyncStatus().pending).toBe(1);

    await sync.syncNow();
    expect(server.calls.map((c) => c.kind + ":" + (c.table ?? c.name))).toEqual(["insert:ingredients", "rpc:sync_pull"]);
    expect(await db.outbox.count()).toBe(0);
    expect(sync.getSyncStatus()).toMatchObject({ state: "idle", ready: true, pending: 0 });
  });

  it("bez internetu zmiana czeka w kolejce i nic nie jest pobierane", async () => {
    server.respond = () => ({ error: { message: "TypeError: Failed to fetch" } });
    await sync.localInsert("ingredients", { id: uuid(), household_id: H, name: "Jajka" });
    await sync.syncNow();
    expect(await localDb().outbox.count()).toBe(1);
    expect(sync.getSyncStatus().state).toBe("offline");
    expect(server.calls.some((c) => c.name === "sync_pull")).toBe(false);
  });

  it("ponowna wysyłka już zapisanego wiersza (23505) nie blokuje kolejki", async () => {
    server.respond = () => ({ error: { message: "duplicate key", code: "23505" } });
    await sync.localInsert("ingredients", { id: uuid(), household_id: H, name: "Mleko" });
    await sync.syncNow();
    expect(await localDb().outbox.count()).toBe(0);
  });

  it("odrzucona operacja zbiorcza odtwarza jej tabele z serwera", async () => {
    const db = localDb();
    await db.meta.put({ key: "cursor", value: "2026-12-01T00:00:00Z" });
    const planId = uuid();
    await sync.localRpc("plan_range", {}, ["meal_plans"], () => db.t("meal_plans").put({ id: planId, household_id: H }));
    const serverPlan = { id: uuid(), household_id: H, start_date: "2026-12-07" };
    server.pull = { server_time: "2026-12-04T10:00:00Z", deleted: [], meal_plans: [serverPlan] };
    server.respond = () => ({ error: { message: "new row violates row-level security policy", code: "42501" } });
    await sync.syncNow();
    expect(await db.t("meal_plans").get(planId)).toBeUndefined();
    expect(await db.t("meal_plans").get(serverPlan.id)).toMatchObject({ start_date: "2026-12-07" });
    // kursor skasowany = pełne pobranie
    expect(server.calls.find((c) => c.name === "sync_pull")?.payload).toEqual({ p_since: null });
  });
});

describe("pobieranie zmian", () => {
  it("nie nadpisuje wiersza zmienionego w telefonie, dopóki zmiana czeka", async () => {
    const db = localDb();
    const id = uuid();
    await db.t("ingredients").put({ id, household_id: H, name: "Ser" });
    // w trakcie wysyłki użytkownik zmienia ten sam wiersz (nowa zmiana jeszcze nie wysłana)
    let first = true;
    server.respond = async () => {
      if (first) {
        first = false;
        await sync.localUpdate("ingredients", { id }, { name: "Ser lokalny" });
      }
      return { error: null };
    };
    server.pull = { server_time: "2026-12-04T10:00:00Z", deleted: [], ingredients: [{ id, household_id: H, name: "Ser z serwera" }] };
    await sync.localUpdate("ingredients", { id }, { name: "Ser 1" });
    await sync.syncNow();
    expect(await db.t("ingredients").get(id)).toMatchObject({ name: "Ser lokalny" });
    expect(await db.outbox.count()).toBe(1);
  });

  it("nie rusza tabel zmienianych przez czekającą operację zbiorczą", async () => {
    const db = localDb();
    const localPlan = uuid();
    let first = true;
    server.respond = async () => {
      if (first) {
        first = false;
        await sync.localRpc("plan_range", {}, ["meal_plans"], () => db.t("meal_plans").put({ id: localPlan, household_id: H }));
      }
      return { error: null };
    };
    const gone = uuid();
    await db.t("meal_plans").put({ id: gone, household_id: H });
    server.pull = {
      server_time: "2026-12-04T10:00:00Z",
      deleted: [{ table: "meal_plans", key: gone }],
      meal_plans: [{ id: uuid(), household_id: H }],
    };
    await sync.localInsert("ingredients", { id: uuid(), household_id: H, name: "x" });
    await sync.syncNow();
    const ids = (await db.t("meal_plans").toArray()).map((p) => p.id).sort();
    expect(ids).toEqual([gone, localPlan].sort());
  });

  it("usunięcia z serwera kasują też wiersze zależne", async () => {
    const db = localDb();
    const recipe = uuid();
    await db.t("recipes").put({ id: recipe, household_id: H });
    await db.t("recipe_ingredients").put({ id: uuid(), recipe_id: recipe });
    await db.t("recipe_ratings").put({ recipe_id: recipe, member_id: uuid() });
    server.pull = { server_time: "2026-12-04T10:00:00Z", deleted: [{ table: "recipes", key: recipe }] };
    await sync.syncNow();
    expect(await db.t("recipes").count()).toBe(0);
    expect(await db.t("recipe_ingredients").count()).toBe(0);
    expect(await db.t("recipe_ratings").count()).toBe(0);
  });

  it("kolejne pobranie prosi tylko o zmiany od ostatniego, z zapasem", async () => {
    await sync.syncNow();
    await sync.syncNow();
    const pulls = server.calls.filter((c) => c.name === "sync_pull").map((c) => c.payload);
    expect(pulls[0]).toEqual({ p_since: null });
    expect(pulls[1]).toEqual({ p_since: "2026-12-04T09:59:30.000Z" });
  });
});

describe("konto na urządzeniu", () => {
  it("inny użytkownik na tym samym telefonie nie widzi danych poprzedniego", async () => {
    const db = localDb();
    await sync.initLocal("user-a");
    await db.t("recipes").put({ id: uuid(), household_id: H });
    await sync.initLocal("user-a");
    expect(await db.t("recipes").count()).toBe(1);
    await sync.initLocal("user-b");
    expect(await db.t("recipes").count()).toBe(0);
  });
});

describe("przepis zapisany offline", () => {
  const ING = "22222222-2222-4222-8222-222222222222";
  const base = (id: string, ingredients: { id: string; amount: number }[]) => ({
    id,
    name: "Owsianka",
    servings: 2,
    prep_minutes: 10,
    steps: ["Ugotuj"],
    tags: [],
    fits_container: true,
    shelf_life_days: 2,
    meal_types: ["sniadanie" as const],
    ingredients: ingredients.map((i) => ({ ...i, ingredient_id: ING, unit: "g" })),
  });

  beforeEach(async () => {
    await localDb().t("ingredients").put({ id: ING, household_id: H, name: "Płatki", kcal: 380, protein: 13, fat: 7, carbs: 60 });
  });

  it("liczy wartości, zapisuje lokalnie i wysyła jedną operację save_recipe", async () => {
    const db = localDb();
    const id = uuid();
    const a = uuid();
    const b = uuid();
    expect(await saveRecipeLocal(H, base(id, [{ id: a, amount: 100 }, { id: b, amount: 100 }]))).toEqual({ id });
    expect(await db.t("recipes").get(id)).toMatchObject({ household_id: H, kcal_per_serving: 380, total_grams: 200 });
    expect(await db.t("recipe_ingredients").where("recipe_id").equals(id).count()).toBe(2);

    // edycja bez internetu: usunięty składnik znika, zostały zachowuje id
    await saveRecipeLocal(H, base(id, [{ id: a, amount: 50 }]));
    const rows = await db.t("recipe_ingredients").where("recipe_id").equals(id).toArray();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ id: a, amount: 50 });

    const ops = await db.outbox.toArray();
    expect(ops.map((o) => (o.op === "rpc" ? o.name : o.op))).toEqual(["save_recipe", "save_recipe"]);
  });

  it("odrzuca przepis z produktem, którego nie ma w telefonie", async () => {
    const r = base(uuid(), [{ id: uuid(), amount: 100 }]);
    r.ingredients[0].ingredient_id = uuid();
    expect(await saveRecipeLocal(H, r)).toEqual({ error: "Nie znaleziono części składników." });
    expect(await localDb().outbox.count()).toBe(0);
  });
});

describe("lista zakupów w telefonie", () => {
  const { addDays, todayPL } = dates;
  const RICE = "33333333-3333-4333-8333-333333333333";
  const SALT = "44444444-4444-4444-8444-444444444444";
  const RECIPE = "55555555-5555-4555-8555-555555555555";
  const PLAN = "66666666-6666-4666-8666-666666666666";

  beforeEach(async () => {
    const db = localDb();
    const today = todayPL();
    await db.t("household_members").bulkPut([
      { id: uuid(), household_id: H, default_servings: 1 },
      { id: uuid(), household_id: H, default_servings: 1 },
    ]);
    await db.t("ingredients").bulkPut([
      { id: RICE, household_id: H, name: "Ryż", department: "suche", default_unit: "g" },
      { id: SALT, household_id: H, name: "Sól", department: "suche", default_unit: "g", pantry: true },
    ]);
    await db.t("recipes").put({ id: RECIPE, household_id: H, name: "Ryż z solą", servings: 2 });
    await db.t("recipe_ingredients").bulkPut([
      { id: uuid(), recipe_id: RECIPE, ingredient_id: RICE, amount: 200, unit: "g", position: 0 },
      { id: uuid(), recipe_id: RECIPE, ingredient_id: SALT, amount: 5, unit: "g", position: 1 },
    ]);
    await db.t("meal_plans").put({ id: PLAN, household_id: H, start_date: today, end_date: addDays(today, 6), created_at: new Date().toISOString() });
    await db.t("meal_plan_entries").put({ id: uuid(), plan_id: PLAN, date: today, recipe_id: RECIPE });
  });

  const items = async () => {
    const db = localDb();
    const list = (await db.t("shopping_lists").toArray())[0];
    return (await db.t("shopping_items").where("list_id").equals(String(list.id)).toArray()) as Row[];
  };

  it("układa listę z planu, ze spiżarnią osobno", async () => {
    expect(await shopping.generateShoppingListLocal(H, "plan")).toEqual({ count: 2 });
    const rows = await items();
    expect(rows.find((r) => r.ingredient_id === RICE)).toMatchObject({ need_g: 200, pantry: false, checked: false });
    expect(rows.find((r) => r.ingredient_id === SALT)).toMatchObject({ pantry: true });
    expect(await shopping.shoppingListStale(H)).toBe(false);
  });

  it("zmiana planu = lista do odświeżenia; usunięte (kupione) nie wracają, ręczne zostają", async () => {
    await shopping.generateShoppingListLocal(H, "plan");
    const db = localDb();
    const list = (await db.t("shopping_lists").toArray())[0];
    const manual = uuid();
    await db.t("shopping_items").put({ id: manual, list_id: list.id, name: "Papier", manual: true, checked: false });

    const salt = (await items()).find((r) => r.ingredient_id === SALT)!;
    await shopping.removeShoppingItems(String(list.id), [{ id: String(salt.id), ingredient_id: SALT, manual: false }]);
    expect(await shopping.shoppingListStale(H)).toBe(false);

    await db.t("meal_plan_entries").put({ id: uuid(), plan_id: PLAN, date: addDays(todayPL(), 1), recipe_id: RECIPE });
    expect(await shopping.shoppingListStale(H)).toBe(true);
    await shopping.refreshShoppingListLocal(H);
    const rows = await items();
    expect(rows.find((r) => r.ingredient_id === RICE)).toMatchObject({ need_g: 400 });
    expect(rows.some((r) => r.ingredient_id === SALT)).toBe(false);
    expect(rows.some((r) => r.id === manual)).toBe(true);
    expect(await shopping.shoppingListStale(H)).toBe(false);
  });

  it("bez planu nie ma czego liczyć", async () => {
    await localDb().t("meal_plan_entries").clear();
    expect(await shopping.generateShoppingListLocal(H, "plan")).toEqual({ error: "Brak zaplanowanych posiłków. Najpierw ułóż plan." });
  });
});

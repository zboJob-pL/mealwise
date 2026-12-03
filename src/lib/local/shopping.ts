"use client";
/**
 * Lista zakupów układana w telefonie z lokalnej bazy (działa bez zasięgu) i odświeżana sama,
 * gdy zmieni się plan, porcje, dodatki albo rzeczy dopisane do posiłków.
 * W bazie robi to samo funkcja sync_shopping_list (odhaczenia, „mam w domu” i pozycje ręczne zostają).
 */
import { addDays, todayPL } from "@/lib/dates";
import { buildShoppingList, type ShoppingIngredient, type ShoppingLine, type ShoppingRecipe } from "@/lib/shopping";
import { localDb, type Row } from "./db";
import { stableId } from "./plan";
import { localDeleteMany, localInsert, localRpc, localUpdate } from "./sync";

export type ShoppingScope = "plan" | "session";

type ListRow = {
  id: string;
  household_id: string;
  created_at: string;
  from_date: string | null;
  to_date: string | null;
  scope: ShoppingScope | null;
  cook_date: string | null;
  /** produkty usunięte z listy (kupione): nie wracają przy samoczynnym odświeżaniu */
  removed?: string[] | null;
};

type Computed = { lines: ShoppingLine[]; from: string; to: string; cookDate: string | null };

const s = (v: unknown) => (v == null ? null : String(v));
const n = (v: unknown) => (v == null ? null : Number(v));

async function latestList(householdId: string) {
  const lists = (await localDb().t("shopping_lists").where("household_id").equals(householdId).toArray()) as unknown as ListRow[];
  return lists.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0] ?? null;
}

/**
 * Pozycje listy z planu. scope "plan": dni ostatnio ułożonego planu (od dziś);
 * "session": najbliższe gotowanie (albo to z `cookDate`).
 */
async function compute(householdId: string, scope: ShoppingScope, cookDate?: string | null): Promise<Computed | { error: string }> {
  const db = localDb();
  const today = todayPL();
  const plans = (await db.t("meal_plans").where("household_id").equals(householdId).toArray()) as Row[];
  const planIds = plans.map((p) => String(p.id));
  // zakres ostatnio ułożonego planu, który jeszcze trwa
  const lastPlan = plans
    .filter((p) => String(p.end_date) >= today)
    .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
  const rangeFrom = lastPlan && String(lastPlan.start_date) > today ? String(lastPlan.start_date) : today;
  const rangeTo = lastPlan ? String(lastPlan.end_date) : addDays(today, 13);
  const qFrom = scope === "plan" ? rangeFrom : today;
  const qTo = scope === "plan" ? rangeTo : addDays(today, 13);

  const allEntries = planIds.length ? await db.t("meal_plan_entries").where("plan_id").anyOf(planIds).toArray() : [];
  let entries = allEntries.filter((e) => e.recipe_id && String(e.date) >= qFrom && String(e.date) <= qTo);
  if (entries.length === 0) return { error: "Brak zaplanowanych posiłków. Najpierw ułóż plan." };

  const sessionIds = [...new Set(entries.map((e) => s(e.session_id)).filter((x): x is string => Boolean(x)))];
  const sessions = await db.t("cooking_sessions").bulkGet(sessionIds);
  const cookOf = new Map(sessions.filter(Boolean).map((x) => [String(x!.id), String(x!.cook_date)]));
  const entryCook = (e: Row) => (e.session_id ? (cookOf.get(String(e.session_id)) ?? null) : null);

  let sessionDate: string | null = null;
  if (scope === "session") {
    sessionDate =
      cookDate ??
      entries
        .map(entryCook)
        .filter((d): d is string => Boolean(d) && d! >= today)
        .sort()[0] ??
      null;
    if (!sessionDate) return { error: "Brak nadchodzącej sesji gotowania." };
    entries = entries.filter((e) => entryCook(e) === sessionDate);
    if (entries.length === 0) return { error: "Brak nadchodzącej sesji gotowania." };
  }

  const dates = entries.map((e) => String(e.date)).sort();
  const from = scope === "plan" ? rangeFrom : dates[0];
  const to = scope === "plan" ? rangeTo : dates[dates.length - 1];
  const items = (await db.t("meal_items").where("household_id").equals(householdId).toArray()).filter(
    (i) => String(i.date) >= from && String(i.date) <= to,
  );

  const recipeIds = [
    ...new Set([...entries.map((e) => String(e.recipe_id)), ...items.filter((i) => i.recipe_id).map((i) => String(i.recipe_id))]),
  ];
  const [recipes, recipeIngs, members, prefRows] = await Promise.all([
    db.t("recipes").bulkGet(recipeIds),
    db.t("recipe_ingredients").where("recipe_id").anyOf(recipeIds).toArray(),
    db.t("household_members").where("household_id").equals(householdId).toArray(),
    db.t("household_ingredient_prefs").filter((p) => p.household_id === householdId).toArray(),
  ]);
  const ingredientIds = [
    ...new Set([...recipeIngs.map((r) => String(r.ingredient_id)), ...items.filter((i) => i.ingredient_id).map((i) => String(i.ingredient_id))]),
  ];
  const [ingRows, convRows] = await Promise.all([
    db.t("ingredients").bulkGet(ingredientIds),
    db.t("unit_conversions").where("ingredient_id").anyOf(ingredientIds).toArray(),
  ]);

  const prefs = new Map(prefRows.map((p) => [String(p.ingredient_id), p]));
  const conv = new Map<string, Record<string, number>>();
  for (const c of convRows) conv.set(String(c.ingredient_id), { ...conv.get(String(c.ingredient_id)), [String(c.unit)]: Number(c.grams) });
  const ingredients = new Map<string, ShoppingIngredient>();
  for (const i of ingRows) {
    if (!i) continue;
    const id = String(i.id);
    const pref = prefs.get(id);
    const hasPackagePref = pref && pref.package_g != null;
    ingredients.set(id, {
      id,
      name: String(i.name),
      department: String(i.department ?? "inne"),
      default_unit: String(i.default_unit),
      conversions: conv.get(id) ?? {},
      package_g: hasPackagePref ? n(pref.package_g) : n(i.package_g),
      package_label: hasPackagePref ? s(pref.package_label) : s(i.package_label),
      pantry: pref && pref.pantry != null ? Boolean(pref.pantry) : Boolean(i.pantry),
    });
  }
  const recipeById = new Map(recipes.filter(Boolean).map((r) => [String(r!.id), r!]));
  const linesOf = new Map<string, Row[]>();
  for (const ri of recipeIngs) linesOf.set(String(ri.recipe_id), [...(linesOf.get(String(ri.recipe_id)) ?? []), ri]);

  /** składniki przepisu do kupienia: bez dodatków do wyboru, z wyjątkiem wybranego (albo domyślnego) */
  const recipeLines = (recipeId: string, sideId: string | null) => {
    const rows = linesOf.get(recipeId) ?? [];
    const sides = rows.filter((r) => r.serve_with).sort((a, b) => Number(a.position) - Number(b.position));
    const side = sides.find((r) => r.ingredient_id === sideId) ?? sides[0];
    return rows
      .filter((r) => !r.serve_with || r === side)
      .flatMap((r) => {
        const ingredient = ingredients.get(String(r.ingredient_id));
        return ingredient ? [{ amount: Number(r.amount), unit: String(r.unit), ingredient }] : [];
      });
  };

  const people = Math.max(1, members.length);
  /** ile porcji dania zjedzą wszyscy razem (każdy może jeść inną liczbę porcji) */
  const totalServings = (e: Row) => {
    if (members.length === 0) return 1;
    const own = (e.servings ?? {}) as Record<string, number>;
    return members.reduce((sum, m) => {
      const v = own[String(m.id)];
      return sum + (typeof v === "number" && v >= 0 ? v : Number(m.default_servings ?? 1) || 1);
    }, 0);
  };

  const meals: ShoppingRecipe[] = [
    // lista mnoży przez liczbę domowników, więc dzielnik = porcje przepisu × domownicy / zjedzone porcje
    ...entries.flatMap((e): ShoppingRecipe[] => {
      const recipe = recipeById.get(String(e.recipe_id));
      const eaten = totalServings(e);
      if (!recipe || eaten <= 0) return [];
      return [{ servings: (Math.max(1, Number(recipe.servings)) * people) / eaten, ingredients: recipeLines(String(recipe.id), s(e.side_ingredient_id)) }];
    }),
    // „Ugotuj więcej”: dodatkowe porcje dania w dniu gotowania (dla gości, na zapas)
    ...[...new Set(entries.map((e) => s(e.session_id)).filter((x): x is string => Boolean(x)))].flatMap((sid): ShoppingRecipe[] => {
      const session = sessions.find((x) => x && String(x.id) === sid);
      const extra = (session?.extra ?? {}) as Record<string, number>;
      return Object.entries(extra).flatMap(([recipeId, n]): ShoppingRecipe[] => {
        const recipe = recipeById.get(recipeId);
        if (!recipe || !(Number(n) > 0)) return [];
        const sideId = s(entries.find((e) => e.session_id === sid && e.recipe_id === recipeId)?.side_ingredient_id);
        return [{ servings: (Math.max(1, Number(recipe.servings)) * people) / Number(n), ingredients: recipeLines(recipeId, sideId) }];
      });
    }),
    // dla jednej osoby: dzielnik = liczba domowników (lista liczy porcje na wszystkich)
    ...items.flatMap((i): ShoppingRecipe[] => {
      const share = i.member_id ? people : 1;
      const amount = Number(i.amount);
      if (i.ingredient_id) {
        const ingredient = ingredients.get(String(i.ingredient_id));
        return ingredient ? [{ servings: share, ingredients: [{ amount, unit: String(i.unit), ingredient }] }] : [];
      }
      const recipe = i.recipe_id ? recipeById.get(String(i.recipe_id)) : undefined;
      if (recipe && amount > 0) {
        return [{ servings: (Math.max(1, Number(recipe.servings)) * share) / amount, ingredients: recipeLines(String(recipe.id), null) }];
      }
      return [];
    }),
  ];
  return { lines: buildShoppingList(meals, people), from, to, cookDate: sessionDate };
}

function withoutRemoved(c: Computed | { error: string }, list: ListRow): Computed | { error: string } {
  if ("error" in c || !list.removed?.length) return c;
  const removed = new Set(list.removed);
  return { ...c, lines: c.lines.filter((l) => !removed.has(l.ingredient_id)) };
}

/** „Usuń odhaczone”: pozycje z planu zapamiętujemy jako kupione, żeby odświeżenie ich nie przywracało. */
export async function removeShoppingItems(listId: string, items: { id: string; ingredient_id: string | null; manual: boolean }[]) {
  const fromPlan = items.filter((i) => !i.manual && i.ingredient_id).map((i) => i.ingredient_id!);
  if (fromPlan.length > 0) {
    const list = (await localDb().t("shopping_lists").get(listId)) as unknown as ListRow | undefined;
    const removed = [...new Set([...(list?.removed ?? []), ...fromPlan])];
    await localUpdate("shopping_lists", { id: listId }, { removed });
  }
  await localDeleteMany("shopping_items", items.map((i) => ({ id: i.id })));
}

function computeRead(householdId: string, scope: ShoppingScope, cookDate?: string | null) {
  const db = localDb();
  return db.transaction("r", db.tables, () => compute(householdId, scope, cookDate));
}

// „pantry” (sekcja „Sprawdź w domu”) ustawia się tylko przy dodaniu pozycji: „Kupię” na liście zostaje
const FIELDS = ["name", "quantity", "department", "need", "need_g"] as const;
const norm = (f: (typeof FIELDS)[number], v: unknown) =>
  f === "need_g" ? (v == null ? null : Number(v)) : v == null ? null : String(v);

/** Czy pozycje z planu na liście różnią się od tego, co wynika z planu teraz. */
function differs(current: Row[], lines: ShoppingLine[]) {
  const fromPlan = current.filter((i) => !i.manual);
  if (fromPlan.length !== lines.length) return true;
  const byIngredient = new Map(fromPlan.map((i) => [String(i.ingredient_id), i]));
  return lines.some((l) => {
    const i = byIngredient.get(l.ingredient_id);
    if (!i) return true;
    return FIELDS.some((f) => norm(f, i[f]) !== norm(f, l[f]));
  });
}

async function apply(list: ListRow, scope: ShoppingScope, c: Computed) {
  const db = localDb();
  // id pozycji z listy i produktu: każdy telefon dostaje te same wiersze
  const ids = new Map(await Promise.all(c.lines.map(async (l) => [l.ingredient_id, await stableId(`shopping:${list.id}:${l.ingredient_id}`)] as const)));
  const p_items = c.lines.map((l) => ({ id: ids.get(l.ingredient_id), ...l }));
  await localRpc(
    "sync_shopping_list",
    { p_list: list.id, p_from: c.from, p_to: c.to, p_items, p_scope: scope, p_cook_date: c.cookDate },
    ["shopping_lists", "shopping_items"],
    async () => {
      const now = new Date().toISOString();
      await db.t("shopping_lists").update(list.id, { from_date: c.from, to_date: c.to, scope, cook_date: c.cookDate, updated_at: now });
      const existing = (await db.t("shopping_items").where("list_id").equals(list.id).toArray()).filter((i) => !i.manual);
      const wanted = new Map(c.lines.map((l) => [l.ingredient_id, l]));
      for (const i of existing) {
        const l = wanted.get(String(i.ingredient_id));
        if (!l) await db.t("shopping_items").delete(String(i.id));
        else
          await db.t("shopping_items").update(String(i.id), {
            name: l.name,
            quantity: l.quantity,
            department: l.department,
            need: l.need,
            need_g: l.need_g,
            updated_at: now,
          });
      }
      const have = new Set(existing.map((i) => String(i.ingredient_id)));
      for (const l of c.lines) {
        if (have.has(l.ingredient_id)) continue;
        await db.t("shopping_items").put({
          id: ids.get(l.ingredient_id),
          list_id: list.id,
          ...l,
          checked: false,
          checked_by: null,
          manual: false,
          have: false,
          created_at: now,
          updated_at: now,
        });
      }
    },
  );
}

/** Przycisk „Na gotowanie” / „Na cały plan”: lista od nowa z lokalnej bazy. */
export async function generateShoppingListLocal(householdId: string, scope: ShoppingScope): Promise<{ error?: string; count?: number }> {
  const c = await computeRead(householdId, scope);
  if ("error" in c) return { error: c.error };
  let list = await latestList(householdId);
  if (!list) {
    const id = crypto.randomUUID();
    await localInsert("shopping_lists", { id, household_id: householdId });
    list = (await localDb().t("shopping_lists").get(id)) as unknown as ListRow;
  } else if (list.removed?.length) {
    await localUpdate("shopping_lists", { id: list.id }, { removed: [] });
  }
  await apply(list, scope, c);
  return { count: c.lines.length };
}

/**
 * Czy lista wymaga odświeżenia (do useLiveQuery): tylko lista ułożona z planu w telefonie,
 * a przy gotowaniu tylko do dnia gotowania (potem zakupy są już zrobione).
 */
export async function shoppingListStale(householdId: string) {
  const db = localDb();
  return db.transaction("r", db.tables, async () => {
    const list = await latestList(householdId);
    if (!list?.scope) return false;
    if (list.scope === "session" && (!list.cook_date || list.cook_date < todayPL())) return false;
    const c = withoutRemoved(await compute(householdId, list.scope, list.cook_date), list);
    if ("error" in c) return false;
    const current = await db.t("shopping_items").where("list_id").equals(list.id).toArray();
    return differs(current, c.lines);
  });
}

/** Odświeża listę według tego, z czego powstała (plan albo gotowanie). */
export async function refreshShoppingListLocal(householdId: string) {
  const list = await latestList(householdId);
  if (!list?.scope) return;
  const c = withoutRemoved(await computeRead(householdId, list.scope, list.cook_date), list);
  if ("error" in c) return;
  await apply(list, list.scope, c);
}

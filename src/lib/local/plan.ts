"use client";
/**
 * Plan z lokalnej bazy w telefonie: odczyt, układanie, zamiana dania i blokowanie dni działają od razu,
 * także bez zasięgu. Zmiany idą do Supabase w tle (sync.ts).
 */
import { addDays, diffDays, todayPL } from "@/lib/dates";
import { toGrams } from "@/lib/units";
import { MAX_PLAN_DAYS, generatePlan, suggestAlternatives, type PlanEntry, type PlannerRecipe, type PlanSlot } from "@/lib/planner";
import {
  chosenSide,
  resolveItem,
  sideOptions,
  snackOptions,
  type FoodIngredient,
  type FoodRecipe,
  type MealItem,
  type MealItemRow,
  type SideOption,
} from "@/lib/meal-items";
import { autoSnacksForDay, type MemberProfileRow, type PlanEntryRow } from "@/lib/plan-view";
import type { Household } from "@/lib/types";
import { localDb, type Row } from "./db";
import { localDelete, localInsert, localRpc, localUpdate } from "./sync";

type R = Record<string, unknown>;

async function householdPlanIds(householdId: string) {
  const plans = await localDb().t("meal_plans").where("household_id").equals(householdId).toArray();
  return plans.map((p) => String(p.id));
}

/** Produkty (katalog globalny + własne gospodarstwa) i przepisy z lokalnej bazy. */
export async function loadFoodCatalog(householdId: string) {
  const db = localDb();
  const [ingredients, conversions, recipes, prefs] = await Promise.all([
    db.t("ingredients").filter((i) => !i.household_id || i.household_id === householdId).toArray(),
    db.t("unit_conversions").toArray(),
    db.t("recipes").where("household_id").equals(householdId).toArray(),
    db.t("household_ingredient_prefs").filter((p) => p.household_id === householdId).toArray(),
  ]);
  // ustawienie gospodarstwa wygrywa z katalogiem (0 = nie proponuj jako przekąski)
  const snackPref = new Map(
    prefs.filter((p) => p.snack_amount != null).map((p) => [String(p.ingredient_id), Number(p.snack_amount)]),
  );
  const convByIngredient = new Map<string, Record<string, number>>();
  for (const c of conversions) {
    const m = convByIngredient.get(String(c.ingredient_id)) ?? {};
    m[String(c.unit)] = Number(c.grams);
    convByIngredient.set(String(c.ingredient_id), m);
  }
  const ingredientById = new Map<string, FoodIngredient & { household_id: string | null; department: string }>(
    ingredients.map((i) => [
      String(i.id),
      {
        id: String(i.id),
        name: String(i.name),
        household_id: (i.household_id as string | null) ?? null,
        department: String(i.department ?? "inne"),
        default_unit: String(i.default_unit),
        kcal: Number(i.kcal),
        protein: Number(i.protein),
        fat: Number(i.fat),
        carbs: Number(i.carbs),
        conversions: convByIngredient.get(String(i.id)) ?? {},
        snack_amount: snackPref.has(String(i.id))
          ? snackPref.get(String(i.id))! || null
          : i.snack_amount == null
            ? null
            : Number(i.snack_amount),
      },
    ]),
  );
  const recipeById = new Map<string, FoodRecipe & { photo_path: string | null }>(
    recipes.map((r) => [
      String(r.id),
      {
        id: String(r.id),
        name: String(r.name),
        kcal_per_serving: Number(r.kcal_per_serving),
        protein_per_serving: Number(r.protein_per_serving),
        fat_per_serving: Number(r.fat_per_serving),
        carbs_per_serving: Number(r.carbs_per_serving),
        meal_types: (r.meal_types as string[]) ?? [],
        tags: (r.tags as string[]) ?? [],
        photo_path: (r.photo_path as string | null) ?? null,
      },
    ]),
  );
  return { ingredients: ingredientById, recipes: recipeById };
}

export type FoodCatalog = Awaited<ReturnType<typeof loadFoodCatalog>>;

/** Dodatki do wyboru w przepisach (składniki z flagą serve_with). */
async function recipeSides(recipeIds: string[], recipes: Map<string, Row>, catalog: FoodCatalog) {
  const rows = await localDb()
    .t("recipe_ingredients")
    .where("recipe_id")
    .anyOf(recipeIds)
    .filter((ri) => Boolean(ri.serve_with))
    .toArray();
  const byRecipe = new Map<string, SideOption[]>();
  for (const id of recipeIds) {
    const own = rows.filter((r) => r.recipe_id === id);
    if (own.length === 0) continue;
    byRecipe.set(
      id,
      sideOptions(
        own.map((r) => ({
          ingredient_id: String(r.ingredient_id),
          amount: Number(r.amount),
          unit: String(r.unit),
          position: Number(r.position ?? 0),
        })),
        Number(recipes.get(id)?.servings ?? 1),
        catalog.ingredients,
      ),
    );
  }
  return byRecipe;
}

/** Wpisy planu gospodarstwa w zakresie dat, z przepisem, sesją i dodatkiem (jak loadEntriesBetween na serwerze). */
export async function localEntriesBetween(
  householdId: string,
  from: string,
  to: string,
  catalog?: FoodCatalog,
): Promise<PlanEntryRow[]> {
  const db = localDb();
  const planIds = await householdPlanIds(householdId);
  if (planIds.length === 0) return [];
  const entries = await db
    .t("meal_plan_entries")
    .where("plan_id")
    .anyOf(planIds)
    .filter((e) => String(e.date) >= from && String(e.date) <= to)
    .toArray();
  const recipeIds = [...new Set(entries.map((e) => e.recipe_id).filter(Boolean) as string[])];
  const sessionIds = [...new Set(entries.map((e) => e.session_id).filter(Boolean) as string[])];
  const [recipes, sessions] = await Promise.all([db.t("recipes").bulkGet(recipeIds), db.t("cooking_sessions").bulkGet(sessionIds)]);
  const recipeById = new Map(recipes.filter(Boolean).map((r) => [String(r!.id), r!]));
  const sessionById = new Map(sessions.filter(Boolean).map((s) => [String(s!.id), s!]));
  const sides = catalog ? await recipeSides([...recipeById.keys()], recipeById, catalog) : new Map<string, SideOption[]>();
  return entries
    .map((e): PlanEntryRow => {
      const r = e.recipe_id ? recipeById.get(String(e.recipe_id)) : undefined;
      const s = e.session_id ? sessionById.get(String(e.session_id)) : undefined;
      const options = r ? (sides.get(String(r.id)) ?? []) : [];
      return {
        servings: (e.servings as Record<string, number> | undefined) ?? {},
        sides: options,
        side: chosenSide(options, (e.side_ingredient_id as string | null) ?? null),
        id: String(e.id),
        date: String(e.date),
        slot: e.slot as PlanEntryRow["slot"],
        locked: Boolean(e.locked),
        recipe_id: (e.recipe_id as string | null) ?? null,
        session: s ? { id: String(s.id), cook_date: String(s.cook_date), extra: (s.extra as Record<string, number> | undefined) ?? {} } : null,
        recipe: r
          ? {
              id: String(r.id),
              name: String(r.name),
              kcal_per_serving: Number(r.kcal_per_serving),
              protein_per_serving: Number(r.protein_per_serving),
              fat_per_serving: Number(r.fat_per_serving),
              carbs_per_serving: Number(r.carbs_per_serving),
              prep_minutes: Number(r.prep_minutes),
              fits_container: Boolean(r.fits_container),
              servings: Number(r.servings),
              total_grams: Number(r.total_grams ?? 0),
              photo_path: (r.photo_path as string | null) ?? null,
              tags: (r.tags as string[]) ?? [],
            }
          : null,
      };
    })
    .sort((a, b) => a.date.localeCompare(b.date));
}

/** Rzeczy dopisane do posiłków i przekąski gospodarstwa w zakresie dat. */
export async function localMealItemsBetween(householdId: string, from: string, to: string, catalog: FoodCatalog) {
  const rows = await localDb()
    .t("meal_items")
    .where("household_id")
    .equals(householdId)
    .filter((i) => String(i.date) >= from && String(i.date) <= to)
    .toArray();
  return rows
    .map((r) => resolveItem(r as unknown as MealItemRow, catalog.ingredients, catalog.recipes))
    .filter((i): i is MealItem => i !== null)
    .sort((a, b) => a.date.localeCompare(b.date) || a.position - b.position || a.name.localeCompare(b.name, "pl"));
}

/** Wszystko, czego potrzebuje ekran planu i „Dziś”. */
/**
 * Wszystko do widoku planu, czytane w jednej transakcji: dzięki temu widok na żywo (useLiveQuery)
 * śledzi każdą odczytaną tabelę, także po wielu zagnieżdżonych await (np. zmiana porcji przy daniu).
 */
export function loadLocalPlanView(householdId: string, from: string, to: string) {
  const db = localDb();
  return db.transaction("r", db.tables, () => readPlanView(householdId, from, to));
}

async function readPlanView(householdId: string, from: string, to: string) {
  const db = localDb();
  const catalog = await loadFoodCatalog(householdId);
  const [household, entries, members, items] = await Promise.all([
    db.t("households").get(householdId),
    localEntriesBetween(householdId, from, to, catalog),
    db.t("household_members").where("household_id").equals(householdId).toArray(),
    localMealItemsBetween(householdId, from, to, catalog),
  ]);
  return {
    household: (household as unknown as Household | undefined) ?? null,
    entries,
    items,
    members: (members as unknown as MemberProfileRow[]).sort((a, b) =>
      String((a as R).created_at).localeCompare(String((b as R).created_at)),
    ),
    recipeCount: catalog.recipes.size,
  };
}

export async function localPlannerRecipes(householdId: string): Promise<PlannerRecipe[]> {
  const db = localDb();
  const recipes = await db.t("recipes").where("household_id").equals(householdId).toArray();
  const ingredients = await db
    .t("recipe_ingredients")
    .where("recipe_id")
    .anyOf(recipes.map((r) => String(r.id)))
    .toArray();
  const conversions = await db
    .t("unit_conversions")
    .where("ingredient_id")
    .anyOf([...new Set(ingredients.map((i) => String(i.ingredient_id)))])
    .toArray();
  const conv = new Map<string, Record<string, number>>();
  for (const c of conversions) conv.set(String(c.ingredient_id), { ...conv.get(String(c.ingredient_id)), [String(c.unit)]: Number(c.grams) });
  const ratings = await db
    .t("recipe_ratings")
    .where("recipe_id")
    .anyOf(recipes.map((r) => String(r.id)))
    .toArray();
  const count = (id: string, v: number) => ratings.filter((x) => x.recipe_id === id && Number(x.rating) === v).length;
  return recipes.map((r) => {
    const own = ingredients.filter((i) => i.recipe_id === r.id);
    const servings = Math.max(1, Number(r.servings ?? 1));
    const gramsPerServing: Record<string, number> = {};
    for (const i of own) {
      if (i.serve_with) continue;
      const g = toGrams(Number(i.amount), String(i.unit), conv.get(String(i.ingredient_id)) ?? {});
      if (g) gramsPerServing[String(i.ingredient_id)] = (gramsPerServing[String(i.ingredient_id)] ?? 0) + g / servings;
    }
    return {
      id: String(r.id),
      name: String(r.name),
      fitsContainer: Boolean(r.fits_container),
      shelfLifeDays: Number(r.shelf_life_days),
      prepMinutes: Number(r.prep_minutes),
      mealTypes: (r.meal_types as string[]) ?? [],
      ingredientIds: own.map((i) => String(i.ingredient_id)),
      gramsPerServing,
      liked: count(String(r.id), 1),
      disliked: count(String(r.id), -1),
    };
  });
}

/** Opakowania w sklepie (gramy) dla produktów kupowanych w całości; bez „zawsze mam w domu”. */
async function localPackages(householdId: string) {
  const db = localDb();
  const [ingredients, prefs] = await Promise.all([
    db.t("ingredients").filter((i) => !i.household_id || i.household_id === householdId).toArray(),
    db.t("household_ingredient_prefs").filter((p) => p.household_id === householdId).toArray(),
  ]);
  const prefById = new Map(prefs.map((p) => [String(p.ingredient_id), p]));
  const out: Record<string, number> = {};
  for (const i of ingredients) {
    const pref = prefById.get(String(i.id));
    const pantry = pref?.pantry ?? i.pantry;
    const pkg = pref?.package_g != null ? Number(pref.package_g) : i.package_g != null ? Number(i.package_g) : 0;
    if (!pantry && pkg > 0) out[String(i.id)] = pkg;
  }
  return out;
}

/**
 * Układa plan od wybranego dnia na wybraną liczbę dni w telefonie (natychmiast, bez sieci).
 * Zablokowane dni zostają. Na serwer idzie to samo przez plan_range z tymi samymi id.
 */
export async function generatePlanLocal(
  household: Pick<Household, "id" | "cook_every_days" | "max_prep_minutes" | "snacks_per_day">,
  startDate: string,
  days: number,
): Promise<{ error?: string; warnings?: string[] }> {
  if (!Number.isInteger(days) || days < 1 || days > MAX_PLAN_DAYS) return { error: `Plan może mieć od 1 do ${MAX_PLAN_DAYS} dni.` };
  const today = todayPL();
  const from = startDate < today ? today : startDate;
  const to = addDays(startDate, days - 1);
  if (to < today) return { error: "Nie można układać planu na miniony czas." };

  const [recipes, history, inRange, packages, eaters] = await Promise.all([
    localPlannerRecipes(household.id),
    localEntriesBetween(household.id, addDays(from, -14), addDays(from, -1)),
    localEntriesBetween(household.id, from, to),
    localPackages(household.id),
    localDb()
      .t("household_members")
      .where("household_id")
      .equals(household.id)
      .toArray()
      .then((ms) => ms.reduce((sum, m) => sum + (Number(m.default_servings ?? 1) || 1), 0)),
  ]);
  const lockedRows = inRange.filter((e) => e.locked);
  const locked: PlanEntry[] = lockedRows
    .filter((e) => e.recipe_id && e.slot !== "przekaska")
    .map((e) => ({ date: e.date, slot: e.slot as PlanSlot, recipeId: e.recipe_id!, cookDate: e.session?.cook_date ?? null }));

  const seed = Math.floor(Math.random() * 2 ** 31);
  const result = generatePlan({
    startDate: from,
    days: diffDays(to, from) + 1,
    cookEveryDays: household.cook_every_days,
    maxPrepMinutes: household.max_prep_minutes,
    recipes,
    history: history.filter((h) => h.recipe_id).map((h) => ({ recipeId: h.recipe_id!, date: h.date })),
    locked,
    seed,
    packages,
    // porcje zjadane przez wszystkich razem (ktoś może jeść 1,5 porcji)
    eaters: Math.max(1, eaters),
  });
  const lockedKeys = new Set(locked.map((e) => `${e.date}|${e.slot}`));

  const db = localDb();
  const existingPlan = await db
    .t("meal_plans")
    .where("household_id")
    .equals(household.id)
    .filter((p) => p.start_date === from)
    .first();
  const planId = existingPlan ? String(existingPlan.id) : crypto.randomUUID();
  const existingSessions = existingPlan
    ? await db.t("cooking_sessions").where("plan_id").equals(planId).toArray()
    : [];
  const sessions = result.sessions.map((cookDate) => ({
    id: String(existingSessions.find((s) => s.cook_date === cookDate)?.id ?? crypto.randomUUID()),
    cook_date: cookDate,
  }));
  const sessionIdByDate = new Map(sessions.map((s) => [s.cook_date, s.id]));
  const entries = result.entries
    .filter((e) => !lockedKeys.has(`${e.date}|${e.slot}`))
    .map((e) => ({ id: crypto.randomUUID(), date: e.date, slot: e.slot, recipe_id: e.recipeId, cook_date: e.cookDate }));

  const now = new Date().toISOString();
  await localRpc(
    "plan_range",
    {
      p_household: household.id,
      p_from: from,
      p_to: to,
      p_seed: seed,
      p_sessions: sessions,
      p_entries: entries,
      p_plan_id: planId,
    },
    ["meal_plans", "cooking_sessions", "meal_plan_entries"],
    async () => {
      // to samo co plan_range w bazie
      const planIds = await householdPlanIds(household.id);
      const old = await db
        .t("meal_plan_entries")
        .where("plan_id")
        .anyOf(planIds)
        .filter((e) => String(e.date) >= from && String(e.date) <= to && !e.locked)
        .primaryKeys();
      await db.t("meal_plan_entries").bulkDelete(old);
      await db.t("meal_plans").put({
        ...(existingPlan ?? { id: planId, household_id: household.id, start_date: from }),
        end_date: existingPlan && String(existingPlan.end_date) > to ? existingPlan.end_date : to,
        seed,
        created_at: now,
        updated_at: now,
      });
      for (const s of sessions) {
        if (!existingSessions.some((x) => x.id === s.id)) {
          await db.t("cooking_sessions").put({ id: s.id, plan_id: planId, cook_date: s.cook_date, created_at: now, updated_at: now });
        }
      }
      await db.t("meal_plan_entries").bulkPut(
        entries.map(
          (e): Row => ({
            id: e.id,
            plan_id: planId,
            session_id: e.cook_date ? (sessionIdByDate.get(e.cook_date) ?? null) : null,
            date: e.date,
            slot: e.slot,
            recipe_id: e.recipe_id,
            locked: false,
            created_at: now,
            updated_at: now,
          }),
        ),
      );
      // sprzątanie pustych sesji i planów
      const allPlans = await householdPlanIds(household.id);
      const remaining = await db.t("meal_plan_entries").where("plan_id").anyOf(allPlans).toArray();
      const usedSessions = new Set(remaining.map((e) => e.session_id));
      const usedPlans = new Set(remaining.map((e) => e.plan_id));
      const sessionRows = await db.t("cooking_sessions").where("plan_id").anyOf(allPlans).toArray();
      await db.t("cooking_sessions").bulkDelete(sessionRows.filter((s) => !usedSessions.has(s.id)).map((s) => s.id));
      await db.t("meal_plans").bulkDelete(allPlans.filter((id) => id !== planId && !usedPlans.has(id)));
    },
  );
  const lockedDates = new Set(lockedRows.map((e) => e.date));
  await refreshAutoSnacks(household, dateRangeBetween(from, to).filter((d) => !lockedDates.has(d)));
  return { warnings: result.warnings };
}

function dateRangeBetween(from: string, to: string) {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/**
 * Przekąski dobrane przez planer na podane dni: stare automatyczne znikają, nowe są zapisane jak zwykłe
 * rzeczy w planie (można je wymienić, zmienić ilość albo usunąć). Dopisane ręcznie zostają i się liczą.
 */
async function refreshAutoSnacks(
  household: Pick<Household, "id" | "snacks_per_day">,
  dates: string[],
  makeId: (date: string, memberId: string, position: number) => Promise<string> | string = () => crypto.randomUUID(),
) {
  if (dates.length === 0) return;
  const db = localDb();
  const from = dates[0];
  const to = dates[dates.length - 1];
  const catalog = await loadFoodCatalog(household.id);
  const [entries, items, members] = await Promise.all([
    localEntriesBetween(household.id, from, to, catalog),
    localMealItemsBetween(household.id, from, to, catalog),
    db.t("household_members").where("household_id").equals(household.id).toArray(),
  ]);
  const options = snackOptions([...catalog.recipes.values()], [...catalog.ingredients.values()]);
  const max = Number(household.snacks_per_day ?? 1);
  for (const date of dates) {
    for (const old of items.filter((i) => i.date === date && i.auto && i.slot === "przekaska")) {
      await localDelete("meal_items", { id: old.id });
    }
    const manual = items.filter((i) => i.date === date && !(i.auto && i.slot === "przekaska"));
    const snacks = autoSnacksForDay(date, entries, members as unknown as MemberProfileRow[], manual, options, max);
    for (const { memberId, snack, position } of snacks) {
      await localInsert("meal_items", {
        id: await makeId(date, memberId, position),
        household_id: household.id,
        date,
        slot: "przekaska",
        position,
        member_id: memberId,
        ingredient_id: snack.kind === "ingredient" ? snack.id : null,
        recipe_id: snack.kind === "recipe" ? snack.id : null,
        amount: snack.amount,
        unit: snack.unit,
        auto: true,
      });
    }
  }
}

/** Stałe id z tekstu (ten sam dzień i osoba na dwóch telefonach = ta sama przekąska, bez dubli). */
export async function stableId(text: string) {
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  const hex = [...hash.slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/**
 * Jednorazowo po aktualizacji: plan ułożony wcześniej dostaje zapisane przekąski (dotąd były liczone na bieżąco),
 * na dni od dziś, które mają posiłki i jeszcze nie mają żadnej przekąski.
 */
export async function ensureStoredSnacks(household: Pick<Household, "id" | "snacks_per_day">) {
  const db = localDb();
  const flag = `snacks_v1:${household.id}`;
  if (await db.meta.get(flag)) return;
  await db.meta.put({ key: flag, value: Date.now() });
  const today = todayPL();
  const to = addDays(today, 30);
  const [entries, items] = await Promise.all([
    localEntriesBetween(household.id, today, to),
    db.t("meal_items").where("household_id").equals(household.id).toArray(),
  ]);
  const withSnacks = new Set(items.filter((i) => i.slot === "przekaska").map((i) => String(i.date)));
  const dates = [...new Set(entries.filter((e) => e.recipe_id).map((e) => e.date))]
    .filter((d) => !withSnacks.has(d))
    .sort();
  for (const date of dates) {
    await refreshAutoSnacks(household, [date], (d, m, p) => stableId(`${household.id}|${d}|${m}|${p}|przekaska-v1`));
  }
}

// ---------------------------------------------------------------------------
// Rzeczy w posiłkach (produkty, przepisy, przekąski) i dodatki do wyboru

export type NewMealItem = Pick<MealItemRow, "date" | "slot" | "position" | "member_id" | "ingredient_id" | "recipe_id" | "amount" | "unit">;

export async function addMealItemLocal(householdId: string, item: NewMealItem) {
  await localInsert("meal_items", { id: crypto.randomUUID(), household_id: householdId, ...item, auto: false });
}

export async function updateMealItemLocal(
  id: string,
  patch: Partial<Pick<MealItemRow, "amount" | "unit" | "ingredient_id" | "recipe_id" | "member_id">>,
) {
  await localUpdate("meal_items", { id }, patch);
}

export async function deleteMealItemLocal(id: string) {
  await localDelete("meal_items", { id });
}

/** Czy produkt proponować jako przekąskę i w jakiej porcji (null = nie proponuj). */
export async function setSnackAmountLocal(householdId: string, ingredientId: string, amount: number | null) {
  const key = { household_id: householdId, ingredient_id: ingredientId };
  const value = { snack_amount: amount ?? 0, updated_at: new Date().toISOString() };
  const existing = await localDb().t("household_ingredient_prefs").get([householdId, ingredientId]);
  if (existing) await localUpdate("household_ingredient_prefs", key, value);
  else await localInsert("household_ingredient_prefs", { ...key, ...value });
}

/**
 * Własny produkt w katalogu domu (np. baton, jogurt ze sklepu). `per`: wartości podane na 1 szt. albo na 100 g.
 * Bez wagi sztuki liczymy 1 szt. = 100 g (wtedy wartości na sztukę = na 100 g).
 */
export async function createOwnFoodLocal(
  householdId: string,
  food: {
    name: string;
    department: string;
    per: "szt." | "100 g";
    pieceGrams: number | null;
    kcal: number;
    protein: number;
    fat: number;
    carbs: number;
    snack: boolean;
  },
): Promise<{ error?: string; id?: string }> {
  const name = food.name.trim().replace(/\s+/g, " ");
  if (!name || name.length > 80) return { error: "Podaj nazwę (do 80 znaków)." };
  const db = localDb();
  const lower = name.toLocaleLowerCase("pl");
  const clash = await db
    .t("ingredients")
    .filter((i) => (!i.household_id || i.household_id === householdId) && String(i.name).toLocaleLowerCase("pl") === lower)
    .first();
  if (clash) return { error: "Taki produkt już jest w katalogu. Wyszukaj go na liście." };
  const perPiece = food.per === "szt.";
  const pieceGrams = perPiece ? (food.pieceGrams && food.pieceGrams > 0 ? food.pieceGrams : 100) : null;
  const f = perPiece ? 100 / pieceGrams! : 1;
  const r1 = (n: number) => Math.round(n * f * 100) / 100;
  const id = crypto.randomUUID();
  await localInsert("ingredients", {
    id,
    household_id: householdId,
    name,
    department: food.department,
    default_unit: perPiece ? "szt." : "g",
    kcal: r1(food.kcal),
    protein: r1(food.protein),
    fat: r1(food.fat),
    carbs: r1(food.carbs),
    nutrition_source: "recznie",
    snack_amount: food.snack ? (perPiece ? 1 : 100) : null,
  });
  if (perPiece) await localInsert("unit_conversions", { ingredient_id: id, unit: "szt.", grams: pieceGrams });
  return { id };
}

/** Ile porcji dania zje dana osoba w tym posiłku (0 = nie je). */
export async function setEntryServingsLocal(entryId: string, memberId: string, servings: number) {
  const entry = await localDb().t("meal_plan_entries").get(entryId);
  if (!entry) return;
  const current = (entry.servings as Record<string, number> | undefined) ?? {};
  await localUpdate("meal_plan_entries", { id: entryId }, { servings: { ...current, [memberId]: servings } });
}

/** Dodatek do posiłku z planu (np. dżem zamiast twarogu). */
export async function setEntrySideLocal(entryId: string, ingredientId: string) {
  await localUpdate("meal_plan_entries", { id: entryId }, { side_ingredient_id: ingredientId });
}

/** Wpisy zamieniane razem: to samo danie z tej samej sesji (obiad/kolacja) albo pojedynczy posiłek. */
async function entryGroup(entryId: string) {
  const db = localDb();
  const entry = await db.t("meal_plan_entries").get(entryId);
  if (!entry) return null;
  let group = [entry];
  if (entry.session_id && entry.recipe_id) {
    group = await db
      .t("meal_plan_entries")
      .where("plan_id")
      .equals(String(entry.plan_id))
      .filter((e) => e.session_id === entry.session_id && e.slot === entry.slot && e.recipe_id === entry.recipe_id)
      .toArray();
  }
  const session = entry.session_id ? await db.t("cooking_sessions").get(String(entry.session_id)) : undefined;
  return { entry, group, cookDate: session ? String(session.cook_date) : null };
}

export async function alternativesLocal(entryId: string, householdId: string, maxPrepMinutes: number) {
  const ctx = await entryGroup(entryId);
  if (!ctx) return { suggestions: [], all: [], days: 0 };
  const recipes = await localPlannerRecipes(householdId);
  const planEntries = await localDb().t("meal_plan_entries").where("plan_id").equals(String(ctx.entry.plan_id)).toArray();
  const params = {
    recipes,
    slot: ctx.entry.slot as PlanSlot,
    dates: ctx.group.map((g) => String(g.date)),
    cookDate: ctx.cookDate,
    exclude: ctx.entry.recipe_id ? [String(ctx.entry.recipe_id)] : [],
    planRecipeIds: planEntries.map((e) => e.recipe_id).filter(Boolean) as string[],
    maxPrepMinutes,
  };
  const suggestions = suggestAlternatives(params);
  const all = suggestAlternatives({ ...params, n: 200 });
  return {
    days: ctx.group.length,
    suggestions: suggestions.map((r) => ({ id: r.id, name: r.name, prepMinutes: r.prepMinutes })),
    all: all.map((r) => ({ id: r.id, name: r.name })).sort((a, b) => a.name.localeCompare(b.name, "pl")),
  };
}

export async function swapEntryLocal(entryId: string, recipeId: string) {
  const ctx = await entryGroup(entryId);
  if (!ctx) return { error: "Nie znaleziono posiłku." };
  for (const e of ctx.group) await localUpdate("meal_plan_entries", { id: String(e.id) }, { recipe_id: recipeId });
  return {};
}

export async function setDayLockedLocal(householdId: string, date: string, locked: boolean) {
  const planIds = await householdPlanIds(householdId);
  const entries = await localDb()
    .t("meal_plan_entries")
    .where("plan_id")
    .anyOf(planIds)
    .filter((e) => e.date === date)
    .toArray();
  for (const e of entries) await localUpdate("meal_plan_entries", { id: String(e.id) }, { locked });
}

export type OwnFoodEdit = {
  name: string;
  department: string;
  /** wartości podane na 1 szt. (o wadze pieceGrams) albo na 100 g */
  per: "szt." | "100 g";
  pieceGrams: number | null;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  /** porcja przekąski w jednostce produktu (null = nie jest przekąską) */
  snackAmount: number | null;
  /** opakowanie w sklepie, np. 4 szt. albo 500 g */
  pkg: { amount: number; unit: "g" | "ml" | "szt." } | null;
  pantry: boolean;
};

/** Zmiana własnego produktu gospodarstwa (ekran „Moje produkty”). */
export async function updateOwnFoodLocal(householdId: string, id: string, food: OwnFoodEdit): Promise<{ error?: string }> {
  const name = food.name.trim().replace(/\s+/g, " ");
  if (!name || name.length > 80) return { error: "Podaj nazwę (do 80 znaków)." };
  const db = localDb();
  const lower = name.toLocaleLowerCase("pl");
  const clash = await db
    .t("ingredients")
    .filter((i) => i.id !== id && (!i.household_id || i.household_id === householdId) && String(i.name).toLocaleLowerCase("pl") === lower)
    .first();
  if (clash) return { error: "Produkt o tej nazwie już jest w katalogu." };
  const perPiece = food.per === "szt.";
  const pieceGrams = perPiece ? (food.pieceGrams && food.pieceGrams > 0 ? food.pieceGrams : 100) : null;
  const f = perPiece ? 100 / pieceGrams! : 1;
  const r = (n: number) => Math.round(Math.max(0, n) * f * 100) / 100;
  const gramsOfPkg = food.pkg
    ? food.pkg.unit === "szt."
      ? pieceGrams
        ? food.pkg.amount * pieceGrams
        : null
      : food.pkg.amount
    : null;
  if (food.pkg && !gramsOfPkg) return { error: "Podaj wagę 1 sztuki albo opakowanie w g lub ml." };
  await localUpdate("ingredients", { id }, {
    name,
    department: food.department,
    default_unit: perPiece ? "szt." : "g",
    kcal: r(food.kcal),
    protein: r(food.protein),
    fat: r(food.fat),
    carbs: r(food.carbs),
    snack_amount: food.snackAmount && food.snackAmount > 0 ? food.snackAmount : null,
    package_g: gramsOfPkg,
    package_label: food.pkg ? `${String(food.pkg.amount).replace(".", ",")} ${food.pkg.unit}`.slice(0, 30) : null,
    pantry: food.pantry,
  });
  // ustawienie z listy zakupów („zawsze w domu”, opakowanie) wygrywa z produktem, więc zmieniamy je razem
  const pref = await db.t("household_ingredient_prefs").get([householdId, id]);
  if (pref) {
    await localUpdate(
      "household_ingredient_prefs",
      { household_id: householdId, ingredient_id: id },
      { pantry: null, package_g: null, package_label: null, snack_amount: null, updated_at: new Date().toISOString() },
    );
  }
  if (perPiece) {
    const key = { ingredient_id: id, unit: "szt." };
    if (await db.t("unit_conversions").get([id, "szt."])) await localUpdate("unit_conversions", key, { grams: pieceGrams });
    else await localInsert("unit_conversions", { ...key, grams: pieceGrams });
  }
  return {};
}

/** Przepisy, w których jest produkt (wtedy nie da się go usunąć). */
export async function recipesUsing(ingredientId: string) {
  const db = localDb();
  const rows = await db.t("recipe_ingredients").where("ingredient_id").equals(ingredientId).toArray();
  const recipes = await db.t("recipes").bulkGet([...new Set(rows.map((r) => String(r.recipe_id)))]);
  return recipes.filter(Boolean).map((r) => String(r!.name));
}

/** Usunięcie własnego produktu (znika też z dopisanych do posiłków). */
export async function deleteOwnFoodLocal(id: string): Promise<{ error?: string }> {
  const used = await recipesUsing(id);
  if (used.length > 0) return { error: `Produkt jest w przepisach: ${used.join(", ")}. Najpierw usuń go z nich.` };
  await localDelete("ingredients", { id });
  return {};
}

/** Ocena dania przez domownika: 1 smakuje, 0 może być, -1 nie smakuje, null = bez oceny. */
export async function rateRecipeLocal(recipeId: string, memberId: string, rating: -1 | 0 | 1 | null) {
  const key = { recipe_id: recipeId, member_id: memberId };
  const existing = await localDb().t("recipe_ratings").get([recipeId, memberId]);
  if (rating === null) {
    if (existing) await localDelete("recipe_ratings", key);
    return;
  }
  const value = { rating, rated_at: new Date().toISOString() };
  if (existing) await localUpdate("recipe_ratings", key, value);
  else await localInsert("recipe_ratings", { ...key, ...value });
}

/** „Ugotuj więcej”: dodatkowe porcje dania w dniu gotowania (do listy zakupów, nie do kcal). */
export async function setCookExtraLocal(sessionId: string, recipeId: string, servings: number) {
  const session = await localDb().t("cooking_sessions").get(sessionId);
  if (!session) return;
  const extra = { ...((session.extra as Record<string, number> | undefined) ?? {}) };
  if (servings > 0) extra[recipeId] = servings;
  else delete extra[recipeId];
  await localUpdate("cooking_sessions", { id: sessionId }, { extra });
}

"use client";
/**
 * Plan z lokalnej bazy w telefonie: odczyt, układanie, zamiana dania i blokowanie dni działają od razu,
 * także bez zasięgu. Zmiany idą do Supabase w tle (sync.ts).
 */
import { addDays, diffDays, todayPL } from "@/lib/dates";
import { MAX_PLAN_DAYS, generatePlan, suggestAlternatives, type PlanEntry, type PlannerRecipe, type PlanSlot } from "@/lib/planner";
import { buildSnackOptions, type MemberProfileRow, type PlanEntryRow } from "@/lib/plan-view";
import type { Household } from "@/lib/types";
import { localDb, type Row } from "./db";
import { localRpc, localUpdate } from "./sync";

type R = Record<string, unknown>;

async function householdPlanIds(householdId: string) {
  const plans = await localDb().t("meal_plans").where("household_id").equals(householdId).toArray();
  return plans.map((p) => String(p.id));
}

/** Wpisy planu gospodarstwa w zakresie dat, z przepisem i sesją (jak loadEntriesBetween na serwerze). */
export async function localEntriesBetween(householdId: string, from: string, to: string): Promise<PlanEntryRow[]> {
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
  return entries
    .map((e) => {
      const r = e.recipe_id ? recipeById.get(String(e.recipe_id)) : undefined;
      const s = e.session_id ? sessionById.get(String(e.session_id)) : undefined;
      return {
        id: String(e.id),
        date: String(e.date),
        slot: e.slot as PlanEntryRow["slot"],
        locked: Boolean(e.locked),
        recipe_id: (e.recipe_id as string | null) ?? null,
        session: s ? { cook_date: String(s.cook_date) } : null,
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

/** Wszystko, czego potrzebuje ekran planu i „Dziś”. */
export async function loadLocalPlanView(householdId: string, from: string, to: string) {
  const db = localDb();
  const [household, entries, members, recipes, products] = await Promise.all([
    db.t("households").get(householdId),
    localEntriesBetween(householdId, from, to),
    db.t("household_members").where("household_id").equals(householdId).toArray(),
    db.t("recipes").where("household_id").equals(householdId).toArray(),
    db.t("ingredients").filter((i) => i.household_id === null || i.household_id === undefined).toArray(),
  ]);
  const snackRecipes = recipes.filter((r) => ((r.meal_types as string[]) ?? []).includes("przekaska"));
  return {
    household: (household as unknown as Household | undefined) ?? null,
    entries,
    members: (members as unknown as MemberProfileRow[]).sort((a, b) =>
      String((a as R).created_at).localeCompare(String((b as R).created_at)),
    ),
    snacks: buildSnackOptions(snackRecipes as never, products as never),
    recipeCount: recipes.length,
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
  return recipes.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    fitsContainer: Boolean(r.fits_container),
    shelfLifeDays: Number(r.shelf_life_days),
    prepMinutes: Number(r.prep_minutes),
    mealTypes: (r.meal_types as string[]) ?? [],
    ingredientIds: ingredients.filter((i) => i.recipe_id === r.id).map((i) => String(i.ingredient_id)),
  }));
}

/**
 * Układa plan od wybranego dnia na wybraną liczbę dni w telefonie (natychmiast, bez sieci).
 * Zablokowane dni zostają. Na serwer idzie to samo przez plan_range z tymi samymi id.
 */
export async function generatePlanLocal(
  household: Pick<Household, "id" | "cook_every_days" | "max_prep_minutes">,
  startDate: string,
  days: number,
): Promise<{ error?: string; warnings?: string[] }> {
  if (!Number.isInteger(days) || days < 1 || days > MAX_PLAN_DAYS) return { error: `Plan może mieć od 1 do ${MAX_PLAN_DAYS} dni.` };
  const today = todayPL();
  const from = startDate < today ? today : startDate;
  const to = addDays(startDate, days - 1);
  if (to < today) return { error: "Nie można układać planu na miniony czas." };

  const [recipes, history, inRange] = await Promise.all([
    localPlannerRecipes(household.id),
    localEntriesBetween(household.id, addDays(from, -14), addDays(from, -1)),
    localEntriesBetween(household.id, from, to),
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
  return { warnings: result.warnings };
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

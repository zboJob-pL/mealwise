/**
 * Automatyczny planer posiłków (deterministyczny dla danego ziarna).
 *
 * - Obiad (do pracy) i kolacja pochodzą z sesji gotowania co `cookEveryDays` dni (max 3, bo trwałość max 3 dni).
 *   Danie ugotowane w dniu sesji może być zjedzone w dniu k (licząc od 0) tylko gdy trwałość ≥ k + 1.
 * - Obiad przyjmuje tylko dania z flagą „pojemnik + mikrofalówka”.
 * - Śniadania to szybkie pozycje bez sesji gotowania.
 * - Danie może wystąpić najwyżej `maxUsesPerWeek` razy na 7 dni planu.
 * - Kara za dania z poprzednich dwóch tygodni, premia za wspólne składniki w sesji,
 *   losowanie ważone spośród najlepszych kandydatów.
 * - Resztki z opakowań: gdy danie zużywa tylko część opakowania (np. 200 g z 400 g śmietany), w kolejnych
 *   dniach wolimy dania, które zużyją resztę, póki jest świeża.
 */
import { addDays, dateRange, diffDays } from "./dates";

export type PlanSlot = "sniadanie" | "obiad" | "kolacja";
export const SESSION_SLOTS: PlanSlot[] = ["obiad", "kolacja"];

export type PlannerRecipe = {
  id: string;
  name: string;
  fitsContainer: boolean;
  shelfLifeDays: number;
  prepMinutes: number;
  mealTypes: string[];
  ingredientIds: string[];
  /** gramy składników na 1 porcję (do liczenia resztek z opakowań) */
  gramsPerServing?: Record<string, number>;
  /** oceny domowników: ile osób lubi (👍), a ile nie (👎) */
  liked?: number;
  disliked?: number;
};

/** Lubiane dania częściej, nielubiane rzadko (ale nie znikają, bo ktoś inny może je lubić). */
export function ratingFactor(r: Pick<PlannerRecipe, "liked" | "disliked">) {
  if (r.disliked && r.disliked > 0) return 0.3 / r.disliked;
  return 1 + Math.min(0.6, 0.3 * (r.liked ?? 0));
}

export type PlanEntry = { date: string; slot: PlanSlot; recipeId: string; cookDate: string | null };

export type PlannerInput = {
  startDate: string;
  days: number;
  cookEveryDays: number;
  maxPrepMinutes: number;
  recipes: PlannerRecipe[];
  /** posiłki z ostatnich tygodni przed startDate */
  history?: { recipeId: string; date: string }[];
  /** wpisy zablokowane przez użytkownika, zostają bez zmian */
  locked?: PlanEntry[];
  slots?: PlanSlot[];
  seed: number;
  maxUsesPerWeek?: number;
  /** opakowania w sklepie (gramy) dla składników kupowanych w całości */
  packages?: Record<string, number>;
  /** ile osób je każdy posiłek */
  eaters?: number;
};

export type PlannerResult = { sessions: string[]; entries: PlanEntry[]; warnings: string[] };

const TOP_K = 4;
/** Ile dni otwarte opakowanie nadaje się do zużycia. */
export const LEFTOVER_DAYS = 4;
/** Resztka mniejsza niż ta część opakowania się nie liczy (np. kilka gramów). */
const LEFTOVER_MIN_SHARE = 0.15;

type Leftover = { grams: number; openedOn: string };

/**
 * Resztki z opakowań: zużycie dania (gramy na porcję × porcje) z tego, co zostało, a brakujące kupujemy
 * w całych opakowaniach. Zwraca, ile resztek danie zużyje (w opakowaniach), żeby planer wolał takie dania.
 */
export class PackageTracker {
  private left = new Map<string, Leftover>();
  constructor(private packages: Record<string, number>) {}

  private fresh(id: string, date: string) {
    const l = this.left.get(id);
    const age = l ? diffDays(date, l.openedOn) : -1;
    return l && l.grams > 0 && age >= 0 && age <= LEFTOVER_DAYS ? l : null;
  }

  /** Ile opakowań resztek zużyje danie (0 = żadnych). */
  usage(r: PlannerRecipe, portions: number, date: string) {
    let used = 0;
    for (const [id, g] of Object.entries(r.gramsPerServing ?? {})) {
      const pkg = this.packages[id];
      const l = this.fresh(id, date);
      if (!pkg || !l || l.grams < pkg * LEFTOVER_MIN_SHARE) continue;
      used += Math.min(l.grams, g * portions) / pkg;
    }
    return used;
  }

  consume(r: PlannerRecipe, portions: number, date: string) {
    for (const [id, g] of Object.entries(r.gramsPerServing ?? {})) {
      const pkg = this.packages[id];
      if (!pkg || g <= 0) continue;
      let need = g * portions;
      const l = this.fresh(id, date);
      if (l) {
        const take = Math.min(l.grams, need);
        l.grams -= take;
        need -= take;
      }
      if (need <= 0) continue;
      const bought = Math.max(1, Math.ceil(need / pkg - 0.05)) * pkg;
      this.left.set(id, { grams: Math.max(0, bought - need), openedOn: date });
    }
  }

  /** Resztki, które zostaną (do podpowiedzi). */
  remaining(date: string) {
    return [...this.left.entries()]
      .filter(([id, l]) => this.fresh(id, date) && l.grams >= this.packages[id] * LEFTOVER_MIN_SHARE)
      .map(([id, l]) => ({ ingredientId: id, grams: Math.round(l.grams) }));
  }
}

/** Premia za zużycie resztek: pół opakowania resztek ≈ +25%, najwyżej +60%. */
function leftoverBonus(packagesUsed: number) {
  return 1 + Math.min(0.6, packagesUsed * 0.5);
}

export function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function fitsSlot(r: PlannerRecipe, slot: PlanSlot) {
  if (slot === "obiad") return r.fitsContainer && r.mealTypes.includes("obiad");
  return r.mealTypes.includes(slot);
}

export function sessionLength(cookEveryDays: number) {
  return Math.min(3, Math.max(1, Math.round(cookEveryDays)));
}

function historyFactor(recipeId: string, startDate: string, history: { recipeId: string; date: string }[]) {
  let f = 1;
  for (const h of history) {
    if (h.recipeId !== recipeId) continue;
    const ago = diffDays(startDate, h.date);
    if (ago >= 1 && ago <= 7) f = Math.min(f, 0.25);
    else if (ago > 7 && ago <= 14) f = Math.min(f, 0.6);
  }
  return f;
}

function weightedPick<T extends { score: number }>(items: T[], rand: () => number): T | undefined {
  const top = [...items].sort((a, b) => b.score - a.score).slice(0, TOP_K);
  const total = top.reduce((s, i) => s + i.score, 0);
  if (top.length === 0 || total <= 0) return top[0];
  let x = rand() * total;
  for (const i of top) {
    x -= i.score;
    if (x <= 0) return i;
  }
  return top[top.length - 1];
}

export function generatePlan(input: PlannerInput): PlannerResult {
  const {
    startDate,
    days,
    maxPrepMinutes,
    recipes,
    history = [],
    locked = [],
    slots = ["sniadanie", "obiad", "kolacja"],
    seed,
    maxUsesPerWeek = 3,
    packages = {},
    eaters = 1,
  } = input;
  const tracker = new PackageTracker(packages);
  const rand = mulberry32(seed);
  const dates = dateRange(startDate, days);
  const L = sessionLength(input.cookEveryDays);
  const warnings = new Set<string>();
  const entries: PlanEntry[] = [...locked];
  const byId = new Map(recipes.map((r) => [r.id, r]));

  const isLocked = (date: string, slot: PlanSlot) => locked.some((e) => e.date === date && e.slot === slot);
  /** ile razy danie występuje w 7-dniowym oknie wokół daty */
  const usesNear = (recipeId: string, date: string) =>
    entries.filter((e) => e.recipeId === recipeId && Math.abs(diffDays(e.date, date)) < 7).length;

  const quick = (r: PlannerRecipe) => r.prepMinutes <= maxPrepMinutes;

  // --- śniadania: bez sesji, różne dzień po dniu (wybierane razem z sesją, żeby resztki szły po kolei)
  const breakfastPool = recipes.filter((r) => fitsSlot(r, "sniadanie"));
  let yesterday: string | null = null;
  const pickBreakfast = (date: string) => {
    if (!slots.includes("sniadanie")) return;
    if (isLocked(date, "sniadanie")) {
      yesterday = locked.find((e) => e.date === date && e.slot === "sniadanie")?.recipeId ?? null;
      return;
    }
    if (breakfastPool.length === 0) {
      warnings.add("Brak przepisów na śniadanie, ten posiłek zostaje pusty.");
      return;
    }
    const scored = breakfastPool.map((r) => {
      let score = historyFactor(r.id, startDate, history) * 0.5 + 0.5;
      if (r.id === yesterday) score *= 0.1;
      if (usesNear(r.id, date) >= maxUsesPerWeek) score *= 0.05;
      score *= leftoverBonus(tracker.usage(r, eaters, date));
      score *= ratingFactor(r);
      return { recipe: r, score };
    });
    const pick = weightedPick(scored, rand)!;
    entries.push({ date, slot: "sniadanie", recipeId: pick.recipe.id, cookDate: null });
    tracker.consume(pick.recipe, eaters, date);
    yesterday = pick.recipe.id;
  };

  // --- sesje gotowania: obiad + kolacja
  const sessionSlots = SESSION_SLOTS.filter((s) => slots.includes(s));
  const sessions = new Set<string>(locked.filter((e) => e.cookDate).map((e) => e.cookDate!));
  let previousBlockDishes: string[] = [];

  for (let start = 0; start < days; start += L) {
    const block = dates.slice(start, start + L);
    const cookDate = block[0];
    const blockDishes: string[] = locked.filter((e) => e.cookDate === cookDate).map((e) => e.recipeId);

    for (const slot of sessionSlots) {
      let k = 0;
      while (k < block.length) {
        if (isLocked(block[k], slot)) {
          k++;
          continue;
        }
        // ile kolejnych dni (bez zablokowanych) trzeba pokryć
        let need = 0;
        while (k + need < block.length && !isLocked(block[k + need], slot)) need++;

        const pool = recipes.filter((r) => fitsSlot(r, slot));
        const strict = pool.filter(quick);
        const source = strict.length > 0 ? strict : pool;
        if (pool.length > 0 && strict.length === 0) warnings.add(`Brak szybkich dań na ${slotLabel(slot)}, biorę dłuższe.`);

        const scored = source
          .map((r) => {
            const span = Math.min(need, r.shelfLifeDays - k, maxUsesPerWeek - usesNear(r.id, block[k]));
            if (span <= 0) return null;
            let score = historyFactor(r.id, startDate, history);
            if (blockDishes.includes(r.id)) score *= 0.05; // to samo danie na obiad i kolację w jednej sesji
            if (previousBlockDishes.includes(r.id)) score *= 0.3; // to samo w dwóch sesjach z rzędu
            score *= 0.6 + 0.4 * (span / need); // wolimy pokryć całą sesję jednym daniem
            const sessionIngredients = new Set(blockDishes.flatMap((id) => byId.get(id)?.ingredientIds ?? []));
            const shared = r.ingredientIds.filter((i) => sessionIngredients.has(i)).length;
            score *= 1 + Math.min(0.45, shared * 0.15);
            score *= leftoverBonus(tracker.usage(r, eaters * span, cookDate));
            score *= ratingFactor(r);
            return { recipe: r, span, score };
          })
          .filter((x): x is { recipe: PlannerRecipe; span: number; score: number } => x !== null);

        const pick = weightedPick(scored, rand);
        if (!pick) {
          warnings.add(
            pool.length === 0
              ? `Brak przepisów na ${slotLabel(slot)}${slot === "obiad" ? " (z flagą „do pojemnika”)" : ""}.`
              : `Za mało przepisów na ${slotLabel(slot)}, część dni została pusta.`,
          );
          k += need;
          continue;
        }
        for (let i = 0; i < pick.span; i++) {
          entries.push({ date: block[k + i], slot, recipeId: pick.recipe.id, cookDate });
        }
        tracker.consume(pick.recipe, eaters * pick.span, cookDate);
        sessions.add(cookDate);
        blockDishes.push(pick.recipe.id);
        k += pick.span;
      }
    }
    previousBlockDishes = blockDishes;
    block.forEach(pickBreakfast);
  }

  entries.sort((a, b) => a.date.localeCompare(b.date) || slotOrder(a.slot) - slotOrder(b.slot));
  return { sessions: [...sessions].sort(), entries, warnings: [...warnings] };
}

/**
 * Propozycje zamiany dania zjadanego w podanych dniach, ugotowanego w `cookDate`.
 * Zwraca do `n` przepisów, które mieszczą się w slocie i wytrzymają do ostatniego dnia.
 */
export function suggestAlternatives(params: {
  recipes: PlannerRecipe[];
  slot: PlanSlot;
  dates: string[];
  cookDate: string | null;
  exclude: string[];
  planRecipeIds: string[];
  maxPrepMinutes: number;
  n?: number;
}) {
  const { recipes, slot, dates, cookDate, exclude, planRecipeIds, maxPrepMinutes, n = 3 } = params;
  const lastDate = [...dates].sort().at(-1)!;
  const needShelf = cookDate ? diffDays(lastDate, cookDate) + 1 : 1;
  return recipes
    .filter((r) => fitsSlot(r, slot) && !exclude.includes(r.id) && r.shelfLifeDays >= needShelf)
    .map((r) => ({
      recipe: r,
      score: ((r.prepMinutes <= maxPrepMinutes ? 2 : 1) + (planRecipeIds.includes(r.id) ? 0 : 1)) * ratingFactor(r),
    }))
    .sort((a, b) => b.score - a.score || a.recipe.name.localeCompare(b.recipe.name, "pl"))
    .slice(0, n)
    .map((x) => x.recipe);
}

export function slotLabel(slot: string) {
  return { sniadanie: "śniadanie", obiad: "obiad do pracy", kolacja: "kolację", przekaska: "przekąskę" }[slot] ?? slot;
}

export function slotOrder(slot: string) {
  return ["sniadanie", "obiad", "kolacja", "przekaska"].indexOf(slot);
}

export { addDays };

/** Najdłuższy plan układany jednym przyciskiem (dni). */
export const MAX_PLAN_DAYS = 14;

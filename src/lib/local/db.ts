"use client";
/**
 * Lokalna kopia danych gospodarstwa w telefonie (IndexedDB przez Dexie).
 * Ekrany czytają stąd od razu, a synchronizacja z Supabase dzieje się w tle (sync.ts).
 */
import Dexie, { type Table } from "dexie";

/** Wiersz dowolnej tabeli zsynchronizowanej z Supabase (kolumny jak w bazie). */
export type Row = Record<string, unknown> & { updated_at?: string };

export type OutboxOp = {
  seq?: number;
  createdAt: number;
} & (
  | {
      table: SyncTable;
      op: "insert" | "update" | "delete";
      /** klucz wiersza: { id } albo kolumny klucza złożonego */
      key: Record<string, string>;
      data?: Row;
    }
  | {
      /** wywołanie funkcji w bazie (np. plan_range), które zmienia wiele wierszy naraz */
      op: "rpc";
      name: string;
      args: Record<string, unknown>;
      /** tabele, które ta operacja zmienia lokalnie (ich wiersze nie są nadpisywane, dopóki czeka) */
      tables: SyncTable[];
    }
);

export type Meta = { key: string; value: unknown };

/** Tabele synchronizowane i ich klucze (w kolejności z sync_pull). */
export const SYNC_TABLES = {
  households: { key: ["id"], indexes: "" },
  household_members: { key: ["id"], indexes: "household_id" },
  ingredients: { key: ["id"], indexes: "household_id,name" },
  unit_conversions: { key: ["ingredient_id", "unit"], indexes: "ingredient_id" },
  recipes: { key: ["id"], indexes: "household_id" },
  recipe_ingredients: { key: ["id"], indexes: "recipe_id,ingredient_id" },
  recipe_ratings: { key: ["recipe_id", "member_id"], indexes: "recipe_id" },
  meal_plans: { key: ["id"], indexes: "household_id,start_date" },
  cooking_sessions: { key: ["id"], indexes: "plan_id" },
  meal_plan_entries: { key: ["id"], indexes: "plan_id,date" },
  shopping_lists: { key: ["id"], indexes: "household_id,created_at" },
  shopping_items: { key: ["id"], indexes: "list_id,ingredient_id" },
  household_ingredient_prefs: { key: ["household_id", "ingredient_id"], indexes: "ingredient_id" },
  meal_items: { key: ["id"], indexes: "household_id,date,ingredient_id,recipe_id,member_id" },
} as const;

export type SyncTable = keyof typeof SYNC_TABLES;

/** Dzieci usuwane razem z rodzicem (jak ON DELETE CASCADE w bazie). */
export const CASCADES: { parent: SyncTable; child: SyncTable; fk: string }[] = [
  { parent: "ingredients", child: "unit_conversions", fk: "ingredient_id" },
  { parent: "recipes", child: "recipe_ingredients", fk: "recipe_id" },
  { parent: "recipes", child: "recipe_ratings", fk: "recipe_id" },
  { parent: "meal_plans", child: "cooking_sessions", fk: "plan_id" },
  { parent: "meal_plans", child: "meal_plan_entries", fk: "plan_id" },
  { parent: "shopping_lists", child: "shopping_items", fk: "list_id" },
  { parent: "ingredients", child: "meal_items", fk: "ingredient_id" },
  { parent: "recipes", child: "meal_items", fk: "recipe_id" },
  { parent: "household_members", child: "meal_items", fk: "member_id" },
];

function storeSpec(table: SyncTable) {
  const { key, indexes } = SYNC_TABLES[table];
  const primary = key.length > 1 ? `[${key.join("+")}]` : key[0];
  return [primary, indexes].filter(Boolean).join(",");
}

class LocalDb extends Dexie {
  outbox!: Table<OutboxOp, number>;
  meta!: Table<Meta, string>;

  constructor() {
    super("mealwise");
    const stores: Record<string, string> = { outbox: "++seq", meta: "key" };
    for (const t of Object.keys(SYNC_TABLES) as SyncTable[]) stores[t] = storeSpec(t);
    // v2: rzeczy w posiłkach (meal_items) i nowe kolumny w starych tabelach: pełne pobranie od nowa
    this.version(2)
      .stores(stores)
      .upgrade((tx) => tx.table("meta").delete("cursor"));
  }

  t(table: SyncTable): Table<Row, unknown> {
    return this.table(table);
  }
}

let instance: LocalDb | null = null;

/** Lokalna baza (tylko w przeglądarce). */
export function localDb() {
  if (typeof indexedDB === "undefined") throw new Error("Brak IndexedDB");
  instance ??= new LocalDb();
  return instance;
}

/** Klucz wiersza w formie, której używa Dexie (wartość albo tablica dla klucza złożonego). */
export function dexieKey(table: SyncTable, key: Record<string, string>) {
  const cols = SYNC_TABLES[table].key;
  return cols.length > 1 ? cols.map((c) => key[c]) : key[cols[0]];
}

export function keyOf(table: SyncTable, row: Row): Record<string, string> {
  return Object.fromEntries(SYNC_TABLES[table].key.map((c) => [c, String(row[c])]));
}

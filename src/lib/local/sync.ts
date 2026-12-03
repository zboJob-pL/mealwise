"use client";
/**
 * Synchronizacja lokalnej bazy z Supabase.
 * - zapis: od razu w telefonie + operacja w kolejce (outbox), wysyłana w tle, także po powrocie zasięgu
 * - odczyt: sync_pull zwraca zmiany od ostatniej synchronizacji (RLS: tylko dane gospodarstwa)
 * Konflikty: wygrywa późniejszy zapis na serwerze. Zmiany czekające w kolejce nie są nadpisywane pobranymi.
 */
import { createClient } from "@/lib/supabase/client";
import { CASCADES, SYNC_TABLES, dexieKey, keyOf, localDb, type OutboxOp, type Row, type SyncTable } from "./db";

/** Zapas przy pobieraniu zmian: zapis z dłuższej transakcji może mieć updated_at sprzed poprzedniej synchronizacji. */
const CURSOR_OVERLAP_MS = 30_000;

export type SyncStatus = {
  state: "idle" | "syncing" | "offline" | "error";
  /** czy lokalna baza ma już pełną kopię danych */
  ready: boolean;
  lastSync: number | null;
  pending: number;
};

let status: SyncStatus = { state: "idle", ready: false, lastSync: null, pending: 0 };
const listeners = new Set<() => void>();

function setStatus(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch };
  listeners.forEach((l) => l());
}

export function getSyncStatus() {
  return status;
}

export function subscribeSync(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function isNetworkError(message: string | undefined) {
  if (typeof navigator !== "undefined" && !navigator.onLine) return true;
  return /fetch|network|load failed|timed out|offline/i.test(message ?? "");
}

// ---------------------------------------------------------------------------
// Zapisy lokalne (natychmiast na ekranie, w tle do bazy)

type NewOp = OutboxOp extends infer T ? (T extends OutboxOp ? Omit<T, "createdAt"> : never) : never;

async function enqueue(op: NewOp, apply: () => Promise<unknown>) {
  const db = localDb();
  const tables = op.op === "rpc" ? op.tables : [op.table];
  await db.transaction("rw", [...tables.map((t) => db.table(t)), db.outbox], async () => {
    await apply();
    await db.outbox.add({ ...op, createdAt: Date.now() });
  });
  setStatus({ pending: await db.outbox.count() });
  scheduleSync();
}

export async function localInsert(table: SyncTable, row: Row) {
  const now = new Date().toISOString();
  const full = { created_at: now, updated_at: now, ...row };
  await enqueue({ table, op: "insert", key: keyOf(table, full), data: row }, () => localDb().t(table).put(full));
}

export async function localUpdate(table: SyncTable, key: Record<string, string>, patch: Row) {
  await enqueue({ table, op: "update", key, data: patch }, () =>
    localDb().t(table).update(dexieKey(table, key), { ...patch, updated_at: new Date().toISOString() }),
  );
}

export async function localDelete(table: SyncTable, key: Record<string, string>) {
  await enqueue({ table, op: "delete", key }, () => deleteWithChildren(table, key));
}

/**
 * Operacja na wielu wierszach naraz (np. ułożenie planu): `apply` zmienia lokalną bazę od razu,
 * a funkcja `name` w bazie zrobi to samo na serwerze przy synchronizacji.
 */
export async function localRpc(
  name: string,
  args: Record<string, unknown>,
  tables: SyncTable[],
  apply: () => Promise<unknown>,
) {
  await enqueue({ op: "rpc", name, args, tables }, apply);
}

/** Usunięcie wielu wierszy naraz (np. „Usuń odhaczone”). */
export async function localDeleteMany(table: SyncTable, keys: Record<string, string>[]) {
  for (const key of keys) await localDelete(table, key);
}

async function deleteWithChildren(table: SyncTable, key: Record<string, string>) {
  const db = localDb();
  await db.t(table).delete(dexieKey(table, key));
  for (const c of CASCADES.filter((x) => x.parent === table)) {
    await db.t(c.child).where(c.fk).equals(key.id).delete();
  }
}

// ---------------------------------------------------------------------------
// Wysyłka kolejki

async function push(): Promise<"ok" | "offline"> {
  const db = localDb();
  const supabase = createClient();
  const ops = await db.outbox.orderBy("seq").toArray();
  for (const op of ops) {
    let error: { message: string; code?: string } | null = null;
    try {
      if (op.op === "rpc") ({ error } = await supabase.rpc(op.name, op.args));
      else if (op.op === "insert") ({ error } = await supabase.from(op.table).insert(op.data!));
      else if (op.op === "update") ({ error } = await supabase.from(op.table).update(op.data!).match(op.key));
      else ({ error } = await supabase.from(op.table).delete().match(op.key));
    } catch (e) {
      error = { message: e instanceof Error ? e.message : String(e) };
    }
    if (error && isNetworkError(error.message)) return "offline";
    // 23505: wiersz już jest (np. ponowna wysyłka po zerwanym połączeniu). Inny błąd (np. RLS) = operacji
    // nie da się wykonać; usuwamy ją, a następne pobranie przywróci stan z serwera.
    if (error && error.code !== "23505") {
      console.warn("Mealwise: odrzucona zmiana", op.op === "rpc" ? op.name : op.table, error.message);
      if (op.op === "rpc") {
        // lokalnie zastosowana operacja zbiorcza nie przeszła: odtwarzamy te tabele w całości z serwera
        await db.transaction("rw", [...op.tables.map((t) => db.table(t)), db.meta], async () => {
          await Promise.all(op.tables.map((t) => db.t(t).clear()));
          await db.meta.delete("cursor");
        });
      }
    }
    await db.outbox.delete(op.seq!);
  }
  setStatus({ pending: await db.outbox.count() });
  return "ok";
}

// ---------------------------------------------------------------------------
// Pobieranie zmian

type PullResult = Record<string, unknown> & {
  server_time: string;
  deleted: { table: string; key: string }[];
};

async function pull(): Promise<"ok" | "offline" | "error"> {
  const db = localDb();
  const cursor = (await db.meta.get("cursor"))?.value as string | undefined;
  const since = cursor ? new Date(new Date(cursor).getTime() - CURSOR_OVERLAP_MS).toISOString() : null;
  let data: PullResult | null = null;
  try {
    const res = await createClient().rpc("sync_pull", { p_since: since });
    if (res.error) return isNetworkError(res.error.message) ? "offline" : "error";
    data = res.data as PullResult;
  } catch (e) {
    return isNetworkError(e instanceof Error ? e.message : "") ? "offline" : "error";
  }

  const tables = Object.keys(SYNC_TABLES) as SyncTable[];
  await db.transaction("rw", [...tables.map((t) => db.table(t)), db.outbox, db.meta], async () => {
    // zmiany czekające w kolejce mają pierwszeństwo przed tym, co przyszło z serwera
    const ops = await db.outbox.toArray();
    const pending = new Set(
      ops.flatMap((o) => (o.op === "rpc" ? [] : [`${o.table}:${JSON.stringify(dexieKey(o.table, o.key))}`])),
    );
    // tabele zmieniane przez czekającą operację zbiorczą (np. plan ułożony offline) zostają lokalne do jej wysłania
    const frozen = new Set(ops.flatMap((o) => (o.op === "rpc" ? o.tables : [])));
    for (const t of tables) {
      if (frozen.has(t)) continue;
      const rows = ((data![t] as Row[]) ?? []).filter(
        (r) => !pending.has(`${t}:${JSON.stringify(dexieKey(t, keyOf(t, r)))}`),
      );
      if (rows.length) await db.t(t).bulkPut(rows);
    }
    for (const d of data!.deleted ?? []) {
      if (!(d.table in SYNC_TABLES) || frozen.has(d.table as SyncTable)) continue;
      const t = d.table as SyncTable;
      const parts = d.key.split("|");
      const key = Object.fromEntries(SYNC_TABLES[t].key.map((c, i) => [c, parts[i]]));
      await deleteWithChildren(t, key);
    }
    await db.meta.put({ key: "cursor", value: data!.server_time });
  });
  return "ok";
}

// ---------------------------------------------------------------------------
// Pętla synchronizacji

let running: Promise<void> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | null = null;

/** Wyślij zaległe zmiany i pobierz nowe. Kolejne wywołania w trakcie łączą się w jedno. */
export function syncNow(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    do {
      again = false;
      setStatus({ state: "syncing" });
      const pushed = await push();
      const pulled = pushed === "ok" ? await pull() : "offline";
      if (pulled === "ok") setStatus({ state: "idle", ready: true, lastSync: Date.now() });
      else setStatus({ state: pulled });
    } while (again);
  })().finally(() => {
    running = null;
  });
  return running;
}

/** Synchronizacja chwilę po zapisie (kilka szybkich kliknięć = jedno wysłanie). */
export function scheduleSync(delayMs = 400) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => {
    timer = null;
    void syncNow();
  }, delayMs);
}

/**
 * Przygotowanie lokalnej bazy dla zalogowanego użytkownika. Inny użytkownik na tym samym urządzeniu
 * = czyścimy dane poprzedniego.
 */
export async function initLocal(userId: string) {
  const db = localDb();
  const owner = (await db.meta.get("user"))?.value;
  if (owner && owner !== userId) await clearLocal();
  await db.meta.put({ key: "user", value: userId });
  const hasCursor = Boolean(await db.meta.get("cursor"));
  setStatus({ ready: hasCursor, pending: await db.outbox.count() });
}

/** Czyści lokalne dane (wylogowanie). */
export async function clearLocal() {
  const db = localDb();
  await Promise.all(db.tables.map((t) => t.clear()));
  // strony i zdjęcia zapisane przez service workera też należą do poprzedniego konta
  if (typeof caches !== "undefined") {
    const keys = await caches.keys().catch(() => [] as string[]);
    for (const k of keys) {
      if (k === "mealwise-photos") await caches.delete(k);
      else if (k.startsWith("mealwise-pages")) {
        // strona „offline” zostaje (nie zawiera danych)
        const cache = await caches.open(k);
        const reqs = await cache.keys();
        await Promise.all(reqs.filter((r) => new URL(r.url).pathname !== "/offline").map((r) => cache.delete(r)));
      }
    }
  }
  setStatus({ ready: false, lastSync: null, pending: 0 });
}

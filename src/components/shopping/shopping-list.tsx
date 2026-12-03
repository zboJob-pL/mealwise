"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Check, ChevronDown, Home, Loader2, MoreHorizontal, Plus, ShoppingCart, Trash2, Undo2 } from "lucide-react";
import { DEPARTMENTS } from "@/lib/departments";
import { formatDayPL } from "@/lib/dates";
import { localDb } from "@/lib/local/db";
import { localInsert, localUpdate, syncNow } from "@/lib/local/sync";
import { refreshShoppingListLocal, removeShoppingItems, shoppingListStale, type ShoppingScope } from "@/lib/local/shopping";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { EmptyState } from "@/components/empty-state";
import { PageHeader } from "@/components/page-header";
import { useSyncStatus } from "@/components/local-sync";
import { GenerateListButtons } from "./generate-buttons";
import { ItemMenu } from "./item-menu";

export type Item = {
  id: string;
  list_id: string;
  name: string;
  quantity: string | null;
  department: string;
  checked: boolean;
  manual: boolean;
  ingredient_id: string | null;
  need: string | null;
  pantry: boolean;
  have: boolean;
};

type List = {
  id: string;
  household_id: string;
  from_date: string | null;
  to_date: string | null;
  created_at: string;
  scope: ShoppingScope | null;
};

/**
 * Lista zakupów z lokalnej bazy w telefonie: działa bez zasięgu (np. w sklepie), zmiany wysyłają się w tle,
 * a odhaczenia domowników przychodzą na żywo.
 */
export function ShoppingList({
  householdId,
  userId,
  departmentOrder,
}: {
  householdId: string;
  userId: string;
  departmentOrder: string[];
}) {
  const sync = useSyncStatus();
  const data = useLiveQuery(async () => {
    const db = localDb();
    const lists = (await db.t("shopping_lists").where("household_id").equals(householdId).toArray()) as unknown as List[];
    const list = lists.sort((a, b) => b.created_at.localeCompare(a.created_at))[0] ?? null;
    const items = list
      ? ((await db.t("shopping_items").where("list_id").equals(list.id).toArray()) as unknown as Item[])
      : [];
    return { list, items };
  }, [householdId]);
  // lista z planu odświeża się sama, gdy plan, porcje albo dodatki się zmienią
  const stale = useLiveQuery(() => (sync.ready ? shoppingListStale(householdId) : false), [householdId, sync.ready]);
  const refreshing = useRef(false);
  useEffect(() => {
    if (!stale || refreshing.current) return;
    refreshing.current = true;
    void refreshShoppingListLocal(householdId).finally(() => {
      refreshing.current = false;
    });
  }, [stale, householdId]);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [draft, setDraft] = useState("");
  const [menuItem, setMenuItem] = useState<Item | null>(null);

  const list = data?.list ?? null;
  const items = useMemo(() => data?.items ?? [], [data]);

  function toggle(item: Item) {
    const checked = !item.checked;
    void localUpdate("shopping_items", { id: item.id }, { checked, checked_by: checked ? userId : null });
  }

  /** „Mam w domu” albo przeniesienie między listą a „Sprawdź w domu”. */
  function patchItem(item: Item, patch: Partial<Pick<Item, "have" | "pantry">>) {
    void localUpdate("shopping_items", { id: item.id }, patch);
  }

  async function add(e: React.FormEvent) {
    e.preventDefault();
    const name = draft.trim().slice(0, 120);
    if (!name) return;
    setDraft("");
    const db = localDb();
    let listId = list?.id;
    if (!listId) {
      listId = crypto.randomUUID();
      await localInsert("shopping_lists", { id: listId, household_id: householdId });
    }
    // dział z katalogu, jeśli produkt o tej nazwie istnieje
    const lower = name.toLowerCase();
    const match = await db
      .t("ingredients")
      .filter((i) => String(i.name).toLowerCase() === lower)
      .first();
    await localInsert("shopping_items", {
      id: crypto.randomUUID(),
      list_id: listId,
      name,
      manual: true,
      checked: false,
      pantry: false,
      have: false,
      quantity: null,
      need: null,
      ingredient_id: null,
      department: (match?.department as string | undefined) ?? "inne",
    });
  }

  function clearChecked() {
    if (!list) return;
    void removeShoppingItems(list.id, items.filter((i) => i.checked));
  }

  const toBuy = useMemo(() => items.filter((i) => !i.pantry && !i.have), [items]);
  const pantryItems = useMemo(
    () => items.filter((i) => i.pantry && !i.have).sort((a, b) => a.name.localeCompare(b.name, "pl")),
    [items],
  );
  const haveItems = useMemo(() => items.filter((i) => i.have).sort((a, b) => a.name.localeCompare(b.name, "pl")), [items]);

  // odhaczona pozycja zostaje na miejscu do wyjścia z ekranu; na dół spadają tylko te,
  // które były odhaczone, gdy pierwszy raz je zobaczyliśmy (inaczej lista „skacze” pod palcem)
  const [sunk, setSunk] = useState<Record<string, boolean>>({});
  const unseen = toBuy.filter((i) => !(i.id in sunk));
  if (unseen.length > 0) setSunk((s) => ({ ...s, ...Object.fromEntries(unseen.map((i) => [i.id, i.checked])) }));

  const groups = useMemo(() => {
    const order = [...departmentOrder, ...DEPARTMENTS.map((d) => d.id).filter((d) => !departmentOrder.includes(d))];
    return order
      .map((dep) => ({
        dep,
        label: DEPARTMENTS.find((d) => d.id === dep)?.label ?? "Inne",
        emoji: DEPARTMENTS.find((d) => d.id === dep)?.emoji ?? "🛒",
        items: toBuy
          .filter((i) => (order.includes(i.department) ? i.department : "inne") === dep)
          .sort((a, b) => Number(Boolean(sunk[a.id] ?? a.checked)) - Number(Boolean(sunk[b.id] ?? b.checked)) || a.name.localeCompare(b.name, "pl")),
      }))
      .filter((g) => g.items.length > 0);
  }, [toBuy, departmentOrder, sunk]);

  const left = toBuy.filter((i) => !i.checked).length;
  const done = toBuy.length - left;

  const range =
    list?.from_date && list.to_date
      ? `Na ${formatDayPL(list.from_date, { day: "numeric", month: "short" })} – ${formatDayPL(list.to_date, { day: "numeric", month: "short" })}`
      : undefined;

  if (!data || (!sync.ready && !list)) {
    return (
      <>
        <PageHeader title="Lista zakupów" />
        <div className="flex justify-center py-16 text-muted">
          <Loader2 className="size-6 animate-spin" />
        </div>
      </>
    );
  }

  return (
    <>
    <PageHeader title="Lista zakupów" subtitle={range} />
    <GenerateListButtons householdId={householdId} hasItems={items.length > 0} scope={list?.scope ?? null} />
    <div className="space-y-4">
      <form onSubmit={add} className="flex gap-2">
        <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Dopisz coś, np. papier do pieczenia" maxLength={120} />
        <Button type="submit" size="icon" className="h-12 w-12 shrink-0" disabled={!draft.trim()} aria-label="Dodaj">
          <Plus className="size-5" />
        </Button>
      </form>

      {items.length === 0 ? (
        <EmptyState icon={ShoppingCart} title="Lista jest pusta">
          Wygeneruj ją z planu przyciskiem powyżej albo dopisz rzeczy ręcznie. Odhaczenia widzą na żywo wszyscy domownicy.
        </EmptyState>
      ) : (
        <>
          {toBuy.length > 0 ? (
            <div className="rounded-3xl bg-surface p-4 shadow-soft">
              <div className="mb-2 flex items-baseline justify-between gap-2">
                <span className="font-bold">{left === 0 ? "Wszystko kupione 🎉" : `Zostało ${left} z ${toBuy.length}`}</span>
                <span className="text-sm font-semibold text-accent-strong tabular-nums">
                  {Math.round((done / toBuy.length) * 100)}%
                </span>
              </div>
              <div className="h-2.5 overflow-hidden rounded-full bg-surface-2">
                <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${(done / toBuy.length) * 100}%` }} />
              </div>
              {/* zawsze zajmuje miejsce, żeby pierwsze odhaczenie nie przesuwało listy */}
              <div className="mt-1 flex justify-end text-sm">
                <button
                  className={cn(
                    "-mb-2 inline-flex min-h-10 items-center gap-1 font-medium text-muted hover:text-danger",
                    done === 0 && "invisible",
                  )}
                  onClick={clearChecked}
                  disabled={done === 0}
                >
                  <Trash2 className="size-4" /> Usuń odhaczone
                </button>
              </div>
            </div>
          ) : null}
          {groups.map((g) => {
            const isCollapsed = collapsed[g.dep];
            const remaining = g.items.filter((i) => !i.checked).length;
            return (
              <section key={g.dep} className="overflow-hidden rounded-3xl bg-surface shadow-soft">
                <button
                  className="flex min-h-14 w-full items-center justify-between px-4 py-2 text-left"
                  onClick={() => setCollapsed((c) => ({ ...c, [g.dep]: !c[g.dep] }))}
                  aria-expanded={!isCollapsed}
                >
                  <span className="flex items-center gap-3 font-bold">
                    <span className="flex size-9 items-center justify-center rounded-full bg-accent-soft text-lg">{g.emoji}</span>
                    {g.label}
                  </span>
                  <span className="flex items-center gap-2 text-sm text-muted">
                    {remaining === 0 ? (
                      <Check className="size-4 text-success" />
                    ) : (
                      <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs font-bold text-fg">{remaining}</span>
                    )}
                    <ChevronDown className={cn("size-4 transition", isCollapsed && "-rotate-90")} />
                  </span>
                </button>
                {!isCollapsed ? (
                  <ul className="divide-y divide-border border-t border-border">
                    {g.items.map((item) => (
                      <li key={item.id} className="flex items-stretch">
                        <button
                          onClick={() => toggle(item)}
                          className="flex min-h-14 min-w-0 flex-1 items-center gap-3 py-2 pl-4 text-left active:bg-surface-2"
                          aria-pressed={item.checked}
                        >
                          <span
                            className={cn(
                              "flex size-7 shrink-0 items-center justify-center rounded-full border-2 transition",
                              item.checked ? "border-accent bg-accent text-accent-fg" : "border-muted/40",
                            )}
                          >
                            {item.checked ? <Check className="size-4" strokeWidth={3} /> : null}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className={cn("block text-[17px]", item.checked && "text-muted line-through")}>{item.name}</span>
                            {item.need ? <span className="block text-xs text-muted">potrzeba {item.need}</span> : null}
                          </span>
                          {item.quantity ? (
                            <span className={cn("shrink-0 text-sm font-semibold tabular-nums", item.checked ? "text-muted" : "text-fg")}>
                              {item.quantity}
                            </span>
                          ) : null}
                        </button>
                        <button
                          onClick={() => setMenuItem(item)}
                          className="flex w-12 shrink-0 items-center justify-center text-muted active:bg-surface-2"
                          aria-label={`Więcej: ${item.name}`}
                        >
                          <MoreHorizontal className="size-5" />
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </section>
            );
          })}

          {pantryItems.length > 0 ? (
            <section className="overflow-hidden rounded-3xl bg-surface shadow-soft">
              <button
                className="flex min-h-14 w-full items-center justify-between px-4 py-2 text-left"
                onClick={() => setCollapsed((c) => ({ ...c, __pantry: !c.__pantry }))}
                aria-expanded={Boolean(collapsed.__pantry)}
              >
                <span className="flex items-center gap-3 font-bold">
                  <span className="flex size-9 items-center justify-center rounded-full bg-surface-2 text-lg">🏠</span>
                  <span>
                    Sprawdź w domu
                    <span className="block text-xs font-medium text-muted">Zwykle masz to w szafce</span>
                  </span>
                </span>
                <span className="flex items-center gap-2 text-sm text-muted">
                  <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs font-bold text-fg">{pantryItems.length}</span>
                  <ChevronDown className={cn("size-4 transition", !collapsed.__pantry && "-rotate-90")} />
                </span>
              </button>
              {collapsed.__pantry ? (
                <ul className="divide-y divide-border border-t border-border">
                  {pantryItems.map((item) => (
                    <li key={item.id} className="flex min-h-14 items-center gap-2 py-2 pl-4 pr-2">
                      <span className="min-w-0 flex-1">
                        <span className="block text-[17px]">{item.name}</span>
                        <span className="block text-xs text-muted">potrzeba {item.need ?? item.quantity}</span>
                      </span>
                      <Button size="sm" variant="secondary" onClick={() => patchItem(item, { have: true })}>
                        Mam
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => patchItem(item, { pantry: false })}>
                        Kupię
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ) : null}

          {haveItems.length > 0 ? (
            <section className="px-1">
              <button
                className="flex min-h-11 w-full items-center justify-between text-sm font-semibold text-muted"
                onClick={() => setCollapsed((c) => ({ ...c, __have: !c.__have }))}
                aria-expanded={Boolean(collapsed.__have)}
              >
                <span className="flex items-center gap-2">
                  <Home className="size-4" /> Mam w domu ({haveItems.length})
                </span>
                <ChevronDown className={cn("size-4 transition", !collapsed.__have && "-rotate-90")} />
              </button>
              {collapsed.__have ? (
                <ul className="space-y-1">
                  {haveItems.map((item) => (
                    <li key={item.id} className="flex min-h-11 items-center justify-between gap-2 rounded-2xl bg-surface-2 px-3">
                      <span className="text-sm text-muted line-through">{item.name}</span>
                      <button
                        className="flex min-h-10 items-center gap-1 text-sm font-medium text-accent-strong"
                        onClick={() => patchItem(item, { have: false })}
                      >
                        <Undo2 className="size-4" /> Kupię jednak
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ) : null}
        </>
      )}

      {menuItem ? (
        <ItemMenu
          item={menuItem}
          onClose={() => setMenuItem(null)}
          onHave={() => {
            patchItem(menuItem, { have: true });
            setMenuItem(null);
          }}
          onDone={() => {
            setMenuItem(null);
            void syncNow();
          }}
        />
      ) : null}
    </div>
    </>
  );
}

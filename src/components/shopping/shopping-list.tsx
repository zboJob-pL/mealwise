"use client";
import { useCallback, useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Check, ChevronDown, Home, MoreHorizontal, Plus, ShoppingCart, Trash2, Undo2, WifiOff } from "lucide-react";
import { addManualItem, clearChecked } from "@/app/actions/shopping";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import { DEPARTMENTS } from "@/lib/departments";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { EmptyState } from "@/components/empty-state";
import { ItemMenu } from "./item-menu";

export type Item = {
  id: string;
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

const QUEUE_KEY = "mealwise-shopping-queue";
type Pending = Record<string, boolean>;

function readQueue(): Pending {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "{}");
  } catch {
    return {};
  }
}
function writeQueue(q: Pending) {
  try {
    if (Object.keys(q).length) localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
    else localStorage.removeItem(QUEUE_KEY);
  } catch {}
}

export function ShoppingList({
  listId,
  initialItems,
  departmentOrder,
}: {
  listId: string | null;
  initialItems: Item[];
  departmentOrder: string[];
}) {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>(initialItems);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [draft, setDraft] = useState("");
  const [offline, setOffline] = useState(false);
  const [pending, start] = useTransition();
  const [menuItem, setMenuItem] = useState<Item | null>(null);

  const flush = useCallback(async () => {
    const q = readQueue();
    const ids = Object.keys(q);
    if (!ids.length) return false;
    const supabase = createClient();
    for (const id of ids) {
      const { error } = await supabase.from("shopping_items").update({ checked: q[id] }).eq("id", id);
      if (!error) delete q[id];
    }
    writeQueue(q);
    return true;
  }, []);

  // Zmiany na żywo od innych domowników + wysyłka zaległych odhaczeń po odzyskaniu zasięgu
  useEffect(() => {
    if (!listId) return;
    const supabase = createClient();
    const channel = supabase
      .channel(`shopping-${listId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "shopping_items", filter: `list_id=eq.${listId}` },
        (payload: RealtimePostgresChangesPayload<Item>) => {
          setItems((current) => {
            if (payload.eventType === "DELETE") return current.filter((i) => i.id !== (payload.old as Item).id);
            const row = payload.new as Item;
            const exists = current.some((i) => i.id === row.id);
            return exists ? current.map((i) => (i.id === row.id ? { ...i, ...row } : i)) : [...current, row];
          });
        },
      )
      .subscribe();

    const onOnline = () => {
      setOffline(false);
      flush().then(() => router.refresh());
    };
    const onOffline = () => setOffline(true);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    flush().then((sent) => sent && router.refresh());
    return () => {
      supabase.removeChannel(channel);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, [listId, flush, router]);

  async function toggle(item: Item) {
    const checked = !item.checked;
    setItems((cur) => cur.map((i) => (i.id === item.id ? { ...i, checked } : i)));
    const q = readQueue();
    q[item.id] = checked;
    writeQueue(q);
    if (!navigator.onLine) {
      setOffline(true);
      return;
    }
    const { data: auth } = await createClient().auth.getUser();
    const { error } = await createClient()
      .from("shopping_items")
      .update({ checked, checked_by: checked ? auth.user?.id ?? null : null })
      .eq("id", item.id);
    if (!error) {
      const q2 = readQueue();
      if (q2[item.id] === checked) delete q2[item.id];
      writeQueue(q2);
    } else {
      setOffline(true);
    }
  }

  /** „Mam w domu” albo przeniesienie między listą a „Sprawdź w domu”: od razu na ekranie, w tle do bazy. */
  async function patchItem(item: Item, patch: Partial<Pick<Item, "have" | "pantry">>) {
    setItems((cur) => cur.map((i) => (i.id === item.id ? { ...i, ...patch } : i)));
    const { error } = await createClient().from("shopping_items").update(patch).eq("id", item.id);
    if (error) setOffline(true);
  }

  function add(e: React.FormEvent) {
    e.preventDefault();
    const name = draft.trim();
    if (!name) return;
    setDraft("");
    start(async () => {
      await addManualItem(name);
      router.refresh();
    });
  }

  const toBuy = useMemo(() => items.filter((i) => !i.pantry && !i.have), [items]);
  const pantryItems = useMemo(
    () => items.filter((i) => i.pantry && !i.have).sort((a, b) => a.name.localeCompare(b.name, "pl")),
    [items],
  );
  const haveItems = useMemo(() => items.filter((i) => i.have).sort((a, b) => a.name.localeCompare(b.name, "pl")), [items]);

  const groups = useMemo(() => {
    const order = [...departmentOrder, ...DEPARTMENTS.map((d) => d.id).filter((d) => !departmentOrder.includes(d))];
    return order
      .map((dep) => ({
        dep,
        label: DEPARTMENTS.find((d) => d.id === dep)?.label ?? "Inne",
        emoji: DEPARTMENTS.find((d) => d.id === dep)?.emoji ?? "🛒",
        items: toBuy
          .filter((i) => (order.includes(i.department) ? i.department : "inne") === dep)
          .sort((a, b) => Number(a.checked) - Number(b.checked) || a.name.localeCompare(b.name, "pl")),
      }))
      .filter((g) => g.items.length > 0);
  }, [toBuy, departmentOrder]);

  const left = toBuy.filter((i) => !i.checked).length;
  const done = toBuy.length - left;

  return (
    <div className="space-y-4">
      <form onSubmit={add} className="flex gap-2">
        <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Dopisz coś, np. papier do pieczenia" maxLength={120} />
        <Button type="submit" size="icon" className="h-12 w-12 shrink-0" disabled={pending || !draft.trim()} aria-label="Dodaj">
          <Plus className="size-5" />
        </Button>
      </form>

      {offline ? (
        <p className="flex items-center gap-2 rounded-2xl bg-warn/10 px-3 py-2 text-sm text-warn">
          <WifiOff className="size-4" /> Brak zasięgu. Odhaczenia wyślą się, gdy wróci połączenie.
        </p>
      ) : null}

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
            </div>
          ) : null}
          {done > 0 ? (
            <div className="flex justify-end px-1 text-sm">
              <button
                className="inline-flex min-h-10 items-center gap-1 font-medium text-muted hover:text-danger"
                onClick={() => start(() => clearChecked().then(() => router.refresh()))}
              >
                <Trash2 className="size-4" /> Usuń odhaczone
              </button>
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
            void patchItem(menuItem, { have: true });
            setMenuItem(null);
          }}
          onDone={() => {
            setMenuItem(null);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

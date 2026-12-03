"use client";
import { useMemo, useState, useTransition } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { Home, Loader2, Package, Plus, Search, Trash2 } from "lucide-react";
import { DEPARTMENTS, departmentLabel } from "@/lib/departments";
import { localDb } from "@/lib/local/db";
import { deleteOwnFoodLocal, recipesUsing, updateOwnFoodLocal, type OwnFoodEdit } from "@/lib/local/plan";
import { parseDecimal } from "@/lib/parse";
import { formatAmount } from "@/lib/units";
import { Button } from "@/components/ui/button";
import { Card, Chip } from "@/components/ui/card";
import { Field, Input, Select } from "@/components/ui/field";
import { Sheet } from "@/components/ui/sheet";
import { EmptyState } from "@/components/empty-state";
import { OwnFoodForm } from "@/components/plan/meal-items";

type Product = {
  id: string;
  name: string;
  department: string;
  default_unit: string;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  snack_amount: number | null;
  package_g: number | null;
  package_label: string | null;
  pantry: boolean;
  pieceGrams: number | null;
};

async function loadProducts(householdId: string): Promise<Product[]> {
  const db = localDb();
  return db.transaction("r", db.tables, async () => {
    const rows = await db.t("ingredients").where("household_id").equals(householdId).toArray();
    const conv = await db.t("unit_conversions").where("ingredient_id").anyOf(rows.map((r) => String(r.id))).toArray();
    const piece = new Map(conv.filter((c) => c.unit === "szt.").map((c) => [String(c.ingredient_id), Number(c.grams)]));
    return rows
      .map((r) => ({
        id: String(r.id),
        name: String(r.name),
        department: String(r.department ?? "inne"),
        default_unit: String(r.default_unit),
        kcal: Number(r.kcal),
        protein: Number(r.protein),
        fat: Number(r.fat),
        carbs: Number(r.carbs),
        snack_amount: r.snack_amount == null ? null : Number(r.snack_amount),
        package_g: r.package_g == null ? null : Number(r.package_g),
        package_label: (r.package_label as string | null) ?? null,
        pantry: Boolean(r.pantry),
        pieceGrams: piece.get(String(r.id)) ?? null,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "pl"));
  });
}

/** Wartości tak, jak je widać na etykiecie: na 1 szt. (gdy produkt jest „na sztuki”) albo na 100 g. */
function shown(p: Product) {
  const perPiece = p.default_unit === "szt." && p.pieceGrams;
  const f = perPiece ? p.pieceGrams! / 100 : 1;
  const r = (n: number) => Math.round(n * f * 10) / 10;
  return { perPiece: Boolean(perPiece), kcal: Math.round(p.kcal * f), protein: r(p.protein), fat: r(p.fat), carbs: r(p.carbs) };
}

/** Własne produkty gospodarstwa: edycja wartości, przekąski, opakowania i „zawsze w domu”, usuwanie. */
export function MyProducts({ householdId }: { householdId: string }) {
  const products = useLiveQuery(() => loadProducts(householdId), [householdId]);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<Product | null>(null);
  const [adding, setAdding] = useState(false);
  const visible = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("pl");
    return (products ?? []).filter((p) => !q || p.name.toLocaleLowerCase("pl").includes(q));
  }, [products, query]);

  if (!products) {
    return (
      <div className="flex justify-center py-16 text-muted">
        <Loader2 className="size-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <Button className="w-full" onClick={() => setAdding(true)}>
        <Plus className="size-5" /> Nowy produkt
      </Button>
      {products.length > 5 ? (
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Szukaj w moich produktach" className="pl-10" />
        </div>
      ) : null}
      {products.length === 0 ? (
        <EmptyState icon={Package} title="Nie masz jeszcze własnych produktów">
          Dodasz je tutaj albo przy posiłku w planie, np. baton czy jogurt ze sklepu. Wartości wpiszesz z etykiety albo znajdziesz w Open Food Facts.
        </EmptyState>
      ) : (
        <Card className="divide-y divide-border">
          {visible.map((p) => {
            const v = shown(p);
            return (
              <button key={p.id} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left active:bg-surface-2" onClick={() => setEditing(p)}>
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{p.name}</span>
                  <span className="block text-xs text-muted">
                    {v.kcal} kcal · {formatAmount(v.protein)} g białka {v.perPiece ? `/ 1 szt. (${formatAmount(p.pieceGrams!)} g)` : "/ 100 g"}
                  </span>
                </span>
                <span className="flex shrink-0 flex-wrap justify-end gap-1">
                  {p.snack_amount ? <Chip className="bg-accent-soft text-accent-strong">przekąska</Chip> : null}
                  {p.pantry ? <Chip>w domu</Chip> : null}
                  {p.package_label ? <Chip>{p.package_label}</Chip> : null}
                </span>
              </button>
            );
          })}
          {visible.length === 0 ? <p className="px-4 py-3 text-sm text-muted">Nic nie znaleziono.</p> : null}
        </Card>
      )}
      {editing ? <EditProductSheet householdId={householdId} product={editing} onClose={() => setEditing(null)} /> : null}
      {adding ? (
        <Sheet title="Nowy produkt" onClose={() => setAdding(false)}>
          <OwnFoodForm initialName={query} onCreated={() => setAdding(false)} />
        </Sheet>
      ) : null}
    </div>
  );
}

function EditProductSheet({ householdId, product, onClose }: { householdId: string; product: Product; onClose: () => void }) {
  const v = shown(product);
  const num = (n: number | null | undefined) => (n == null ? "" : String(n).replace(".", ","));
  const pkgMatch = product.package_label?.match(/^([\d,.]+)\s*(g|ml|szt\.)$/);
  const [form, setForm] = useState({
    name: product.name,
    department: product.department,
    per: (v.perPiece ? "szt." : "100 g") as OwnFoodEdit["per"],
    pieceGrams: num(product.pieceGrams),
    kcal: num(v.kcal),
    protein: num(v.protein),
    fat: num(v.fat),
    carbs: num(v.carbs),
    snack: Boolean(product.snack_amount),
    snackAmount: num(product.snack_amount ?? (v.perPiece ? 1 : 100)),
    pkgAmount: pkgMatch ? pkgMatch[1] : "",
    pkgUnit: (pkgMatch ? pkgMatch[2] : v.perPiece ? "szt." : "g") as "g" | "ml" | "szt.",
    pantry: product.pantry,
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));
  const unit = form.per === "szt." ? "szt." : "g";

  function save() {
    setError(null);
    start(async () => {
      const pkgAmount = parseDecimal(form.pkgAmount);
      const res = await updateOwnFoodLocal(householdId, product.id, {
        name: form.name,
        department: form.department,
        per: form.per,
        pieceGrams: parseDecimal(form.pieceGrams) || null,
        kcal: parseDecimal(form.kcal),
        protein: parseDecimal(form.protein),
        fat: parseDecimal(form.fat),
        carbs: parseDecimal(form.carbs),
        snackAmount: form.snack ? parseDecimal(form.snackAmount) || null : null,
        pkg: pkgAmount > 0 ? { amount: pkgAmount, unit: form.pkgUnit } : null,
        pantry: form.pantry,
      });
      if (res.error) setError(res.error);
      else onClose();
    });
  }

  function remove() {
    setError(null);
    start(async () => {
      const used = await recipesUsing(product.id);
      if (used.length === 0 && !window.confirm(`Usunąć „${product.name}”? Zniknie też z posiłków, do których był dopisany.`)) return;
      const res = await deleteOwnFoodLocal(product.id);
      if (res.error) setError(res.error);
      else onClose();
    });
  }

  return (
    <Sheet title={product.name} onClose={onClose}>
      <div className="space-y-4">
        <Field label="Nazwa">
          <Input value={form.name} onChange={(e) => set({ name: e.target.value })} maxLength={80} />
        </Field>
        <Field label="Dział w sklepie">
          <Select value={form.department} onChange={(e) => set({ department: e.target.value })}>
            {DEPARTMENTS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Wartości na">
            <Select value={form.per} onChange={(e) => set({ per: e.target.value as OwnFoodEdit["per"] })}>
              <option value="szt.">1 sztukę</option>
              <option value="100 g">100 g</option>
            </Select>
          </Field>
          {form.per === "szt." ? (
            <Field label="Waga 1 szt. (g)">
              <Input inputMode="decimal" value={form.pieceGrams} onChange={(e) => set({ pieceGrams: e.target.value })} />
            </Field>
          ) : null}
        </div>
        <div className="grid grid-cols-4 gap-2">
          {(
            [
              ["kcal", "kcal"],
              ["protein", "Białko"],
              ["fat", "Tłuszcz"],
              ["carbs", "Węgle"],
            ] as const
          ).map(([k, label]) => (
            <Field key={k} label={label}>
              <Input inputMode="decimal" value={form[k]} onChange={(e) => set({ [k]: e.target.value })} className="px-2 text-center" />
            </Field>
          ))}
        </div>

        <div className="space-y-2 rounded-2xl bg-surface-2 p-3">
          <label className="flex min-h-10 items-center justify-between gap-3 text-sm font-semibold">
            Proponuj jako przekąskę
            <input type="checkbox" className="size-5 accent-[var(--accent)]" checked={form.snack} onChange={(e) => set({ snack: e.target.checked })} />
          </label>
          {form.snack ? (
            <Field label={`Zwykła porcja (${unit})`}>
              <Input inputMode="decimal" value={form.snackAmount} onChange={(e) => set({ snackAmount: e.target.value })} />
            </Field>
          ) : null}
        </div>

        <div className="space-y-2 rounded-2xl bg-surface-2 p-3">
          <p className="text-sm font-semibold">Opakowanie w sklepie</p>
          <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
            <Input inputMode="decimal" value={form.pkgAmount} onChange={(e) => set({ pkgAmount: e.target.value })} placeholder="np. 4 albo 500" />
            <Select value={form.pkgUnit} onChange={(e) => set({ pkgUnit: e.target.value as typeof form.pkgUnit })}>
              <option value="szt.">szt.</option>
              <option value="g">g</option>
              <option value="ml">ml</option>
            </Select>
          </div>
          <p className="text-xs text-muted">Lista zakupów policzy wtedy całe opakowania. Puste = dokładna ilość.</p>
          <label className="flex min-h-10 items-center justify-between gap-3 text-sm font-semibold">
            <span className="inline-flex items-center gap-1.5">
              <Home className="size-4" /> Zawsze mam w domu
            </span>
            <input type="checkbox" className="size-5 accent-[var(--accent)]" checked={form.pantry} onChange={(e) => set({ pantry: e.target.checked })} />
          </label>
        </div>

        <p className="text-xs text-muted">Dział: {departmentLabel(form.department)}. Zmiany widać od razu w planie, kcal i na liście zakupów.</p>
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        <Button className="w-full" size="lg" onClick={save} disabled={pending || !form.name.trim()}>
          Zapisz
        </Button>
        <Button variant="ghost" className="w-full text-danger" onClick={remove} disabled={pending}>
          <Trash2 className="size-4" /> Usuń produkt
        </Button>
      </div>
    </Sheet>
  );
}

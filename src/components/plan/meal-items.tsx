"use client";
import { useMemo, useState, useTransition } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { ArrowLeftRight, Check, ChevronLeft, Cookie, Loader2, Minus, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { cn } from "@/lib/cn";
import { DEPARTMENTS } from "@/lib/departments";
import { parseDecimal } from "@/lib/parse";
import {
  SERVING_UNIT,
  amountLabel,
  ingredientMacros,
  recipeMacros,
  snackOptions,
  unitsFor,
  type MealItem,
  type MealSlot,
  type SideOption,
  type SnackOption,
} from "@/lib/meal-items";
import {
  addMealItemLocal,
  createOwnFoodLocal,
  deleteMealItemLocal,
  loadFoodCatalog,
  setCookExtraLocal,
  setEntryServingsLocal,
  setEntrySideLocal,
  setSnackAmountLocal,
  updateMealItemLocal,
  type FoodCatalog,
} from "@/lib/local/plan";
import Link from "next/link";
import { Button, buttonClass } from "@/components/ui/button";
import type { CookItem } from "./day-card";
import { Sheet } from "@/components/ui/sheet";
import { Field, Input, Select } from "@/components/ui/field";
import { RecipeThumb } from "@/components/food/recipe-thumb";
import { OffSearch } from "@/components/food/off-search";
import { offDisplayName, type OffProduct } from "@/lib/off";
import { usePlanHousehold } from "./plan-context";

export const SLOT_LABELS: Record<MealSlot, string> = {
  sniadanie: "Śniadanie",
  obiad: "Obiad",
  kolacja: "Kolacja",
  przekaska: "Przekąska",
};

const SLOT_TO: Record<MealSlot, string> = { sniadanie: "śniadania", obiad: "obiadu", kolacja: "kolacji", przekaska: "przekąsek" };

export const SNACK_PLACES = ["Po śniadaniu", "Po obiedzie", "Wieczorem"] as const;

/** Wiersz dopisanej rzeczy (produkt, przepis, przekąska) w posiłku. */
export function ItemRow({
  item,
  ownerName,
  editable,
  snack,
}: {
  item: MealItem;
  /** imię osoby, gdy rzecz jest tylko dla niej (puste = dla wszystkich) */
  ownerName?: string | null;
  editable: boolean;
  snack?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const body = (
    <>
      {snack ? (
        <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-muted">
          <Cookie className="size-5" />
        </div>
      ) : (
        <RecipeThumb name={item.name} tags={item.tags} className="size-10 shrink-0 rounded-xl" emojiClassName="text-xl" />
      )}
      <span className="min-w-0 flex-1">
        {snack ? (
          <span className="block text-[11px] font-bold uppercase tracking-wider text-accent">
            {SNACK_PLACES[Math.min(item.position, SNACK_PLACES.length - 1)]}
          </span>
        ) : null}
        <span className="block truncate text-sm font-semibold">
          {snack ? "" : "+ "}
          {item.name} <span className="font-normal text-muted">{item.label}</span>
        </span>
        <span className="block text-xs text-muted">
          <span className="font-semibold text-fg/80">{Math.round(item.macros.kcal)} kcal</span> ·{" "}
          {Math.round(item.macros.protein)} g białka
          {ownerName ? ` · ${ownerName}` : ""}
        </span>
      </span>
    </>
  );
  if (!editable) return <div className="flex items-center gap-3 rounded-2xl px-2 py-1.5">{body}</div>;
  return (
    <>
      <button
        className="flex w-full items-center gap-3 rounded-2xl px-2 py-1.5 text-left transition active:bg-surface-2"
        onClick={() => setOpen(true)}
      >
        {body}
      </button>
      {open ? <EditItemSheet item={item} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function useCatalog(householdId: string) {
  return useLiveQuery(() => loadFoodCatalog(householdId), [householdId]);
}

function AmountInput({
  amount,
  setAmount,
  unit,
  setUnit,
  units,
}: {
  amount: string;
  setAmount: (v: string) => void;
  unit: string;
  setUnit: (v: string) => void;
  units: string[];
}) {
  const n = parseDecimal(amount) ?? 0;
  const step = ["g", "ml"].includes(unit) ? 10 : unit === SERVING_UNIT || unit === "szt." ? 1 : 0.5;
  const bump = (d: number) => setAmount(String(Math.max(step, Math.round((n + d) * 100) / 100)).replace(".", ","));
  return (
    <div className="grid grid-cols-[2.75rem_minmax(0,1fr)_2.75rem_5.5rem] items-center gap-2">
      <Button type="button" variant="secondary" size="icon" onClick={() => bump(-step)} aria-label="Mniej">
        <Minus className="size-4" />
      </Button>
      <Input
        inputMode="decimal"
        value={amount}
        onChange={(e) => setAmount(e.target.value)}
        className="px-2 text-center text-lg font-semibold"
        aria-label="Ilość"
      />
      <Button type="button" variant="secondary" size="icon" onClick={() => bump(step)} aria-label="Więcej">
        <Plus className="size-4" />
      </Button>
      {units.length > 1 ? (
        <Select value={unit} onChange={(e) => setUnit(e.target.value)} className="px-3" aria-label="Jednostka">
          {units.map((u) => (
            <option key={u} value={u}>
              {u}
            </option>
          ))}
        </Select>
      ) : (
        <span className="text-center text-sm font-semibold text-muted">{unitShort(units[0])}</span>
      )}
    </div>
  );
}

function unitShort(unit: string) {
  return unit === SERVING_UNIT ? "porcji" : unit;
}

function macrosFor(catalog: FoodCatalog, ref: { ingredientId?: string | null; recipeId?: string | null }, amount: number, unit: string) {
  if (ref.recipeId) {
    const r = catalog.recipes.get(ref.recipeId);
    return r ? recipeMacros(r, amount) : null;
  }
  const ing = ref.ingredientId ? catalog.ingredients.get(ref.ingredientId) : undefined;
  return ing ? ingredientMacros(ing, amount, unit) : null;
}

function MacroPreview({ macros }: { macros: { kcal: number; protein: number } | null }) {
  if (!macros) return <p className="text-sm text-muted">Tej jednostki nie da się przeliczyć na kcal.</p>;
  return (
    <p className="text-sm text-muted">
      <span className="font-semibold text-fg">{Math.round(macros.kcal)} kcal</span> · {Math.round(macros.protein)} g białka
    </p>
  );
}

/** Edycja dopisanej rzeczy: ilość, dla kogo, wymiana przekąski, usunięcie. */
function EditItemSheet({ item, onClose }: { item: MealItem; onClose: () => void }) {
  const household = usePlanHousehold();
  const catalog = useCatalog(household.id);
  const [amount, setAmount] = useState(String(item.amount).replace(".", ","));
  const [unit, setUnit] = useState(item.recipe_id ? SERVING_UNIT : item.unit);
  const [swapping, setSwapping] = useState(false);
  const [pending, start] = useTransition();
  const snack = item.slot === "przekaska";
  const ing = item.ingredient_id ? catalog?.ingredients.get(item.ingredient_id) : undefined;
  const value = parseDecimal(amount);
  const options = useMemo(
    () => (catalog ? snackOptions([...catalog.recipes.values()], [...catalog.ingredients.values()]) : []),
    [catalog],
  );

  function save() {
    if (!value || value <= 0) return;
    start(async () => {
      await updateMealItemLocal(item.id, { amount: value, unit });
      onClose();
    });
  }

  function swap(o: SnackOption) {
    start(async () => {
      await updateMealItemLocal(item.id, {
        ingredient_id: o.kind === "ingredient" ? o.id : null,
        recipe_id: o.kind === "recipe" ? o.id : null,
        amount: o.amount,
        unit: o.unit,
      });
      onClose();
    });
  }

  if (swapping) {
    return (
      <Sheet
        title={
          <button className="flex items-center gap-1" onClick={() => setSwapping(false)}>
            <ChevronLeft className="size-5" /> Inna przekąska
          </button>
        }
        onClose={onClose}
      >
        <SnackList options={options.filter((o) => o.id !== (item.ingredient_id ?? item.recipe_id))} onPick={swap} pending={pending} />
      </Sheet>
    );
  }

  return (
    <Sheet title={item.name} onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-muted">
          {snack ? `Przekąska · ${SNACK_PLACES[Math.min(item.position, 2)].toLowerCase()}` : `Do posiłku: ${SLOT_LABELS[item.slot]}`}
        </p>
        <AmountInput
          amount={amount}
          setAmount={setAmount}
          unit={unit}
          setUnit={setUnit}
          units={item.recipe_id ? [SERVING_UNIT] : ing ? unitsFor(ing) : [item.unit]}
        />
        {catalog && value ? (
          <MacroPreview macros={macrosFor(catalog, { ingredientId: item.ingredient_id, recipeId: item.recipe_id }, value, unit)} />
        ) : null}
        <Button className="w-full" size="lg" onClick={save} disabled={pending || !value}>
          <Check className="size-5" /> Zapisz
        </Button>
        {snack ? (
          <Button variant="secondary" className="w-full" onClick={() => setSwapping(true)} disabled={pending}>
            <ArrowLeftRight className="size-4" /> Wymień na inną przekąskę
          </Button>
        ) : null}
        {ing ? <SnackToggle householdId={household.id} ingredientId={ing.id} current={ing.snack_amount} unit={ing.default_unit} amount={value} /> : null}
        <Button
          variant="danger"
          className="w-full"
          disabled={pending}
          onClick={() =>
            start(async () => {
              await deleteMealItemLocal(item.id);
              onClose();
            })
          }
        >
          <Trash2 className="size-4" /> Usuń
        </Button>
      </div>
    </Sheet>
  );
}

function SnackToggle({
  householdId,
  ingredientId,
  current,
  unit,
  amount,
}: {
  householdId: string;
  ingredientId: string;
  current: number | null;
  unit: string;
  amount: number | null;
}) {
  const [pending, start] = useTransition();
  const on = Boolean(current);
  return (
    <label className="flex min-h-12 items-center justify-between gap-3 rounded-2xl bg-surface-2 px-4 text-sm font-semibold">
      <span>
        Proponuj jako przekąskę
        <span className="block text-xs font-normal text-muted">
          {on ? `Porcja: ${amountLabel(current!, unit)}` : "Planer będzie go dobierał między posiłkami"}
        </span>
      </span>
      <input
        type="checkbox"
        className="size-5 accent-[var(--accent)]"
        checked={on}
        disabled={pending}
        onChange={(e) =>
          start(() => setSnackAmountLocal(householdId, ingredientId, e.target.checked ? (amount && amount > 0 ? amount : 1) : null))
        }
      />
    </label>
  );
}

function SnackList({ options, onPick, pending }: { options: SnackOption[]; onPick: (o: SnackOption) => void; pending: boolean }) {
  if (options.length === 0) {
    return <p className="py-4 text-sm text-muted">Brak przekąsek. Dodaj własny produkt albo przepis z typem „przekąska”.</p>;
  }
  return (
    <ul className="space-y-2">
      {options.map((o) => (
        <li key={`${o.kind}:${o.id}`}>
          <button
            className="flex w-full items-center justify-between gap-3 rounded-2xl border border-border px-4 py-3 text-left transition hover:border-accent hover:bg-accent-soft disabled:opacity-50"
            onClick={() => onPick(o)}
            disabled={pending}
          >
            <span className="min-w-0">
              <span className="block truncate font-semibold">{o.name}</span>
              <span className="text-xs text-muted">{o.label}</span>
            </span>
            <span className="shrink-0 text-right text-xs text-muted">
              <span className="block font-semibold text-fg">{o.kcal} kcal</span>
              {o.protein} g białka
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

type Picked = { kind: "ingredient" | "recipe"; id: string; name: string };

/** Przycisk „+” przy posiłku: dopisanie produktu albo przepisu do posiłku lub jako przekąski. */
export function AddItemButton({
  date,
  slot,
  meId,
  label,
  className,
  position,
}: {
  date: string;
  slot: MealSlot;
  meId?: string;
  label?: string;
  className?: string;
  /** przekąska: domyślne miejsce w dniu (0 po śniadaniu, 1 po obiedzie, 2 wieczorem) */
  position?: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label={slot === "przekaska" ? "Dodaj przekąskę" : `Dodaj do ${SLOT_TO[slot]}`}
        className={cn(
          "inline-flex min-h-10 items-center justify-center gap-1 rounded-full text-sm font-semibold text-accent-strong transition active:bg-accent-soft",
          label ? "px-3" : "size-10",
          className,
        )}
      >
        <Plus className="size-4" />
        {label}
      </button>
      {open ? <AddItemSheet date={date} slot={slot} meId={meId} defaultPosition={position} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function normalize(s: string) {
  return s
    .toLocaleLowerCase("pl")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/ł/g, "l");
}

function AddItemSheet({
  date,
  slot: initialSlot,
  meId,
  defaultPosition = 0,
  onClose,
}: {
  date: string;
  slot: MealSlot;
  meId?: string;
  defaultPosition?: number;
  onClose: () => void;
}) {
  const household = usePlanHousehold();
  const catalog = useCatalog(household.id);
  // „+” przy posiłku dodaje do tego posiłku, „Dodaj przekąskę” do przekąsek dnia
  const snack = initialSlot === "przekaska";
  const slot = initialSlot;
  const [position, setPosition] = useState(defaultPosition);
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<Picked | null>(null);
  const [creating, setCreating] = useState(false);
  const [amount, setAmount] = useState("1");
  const [unit, setUnit] = useState("g");
  const [onlyMe, setOnlyMe] = useState(snack);
  const [pending, start] = useTransition();

  const options = useMemo(
    () => (catalog ? snackOptions([...catalog.recipes.values()], [...catalog.ingredients.values()]) : []),
    [catalog],
  );
  const results = useMemo(() => {
    if (!catalog || !query.trim()) return [];
    const q = normalize(query.trim());
    const recipes = [...catalog.recipes.values()]
      .filter((r) => normalize(r.name).includes(q))
      .map((r): Picked & { hint: string } => ({ kind: "recipe", id: r.id, name: r.name, hint: "przepis" }));
    const products = [...catalog.ingredients.values()]
      .filter((i) => normalize(i.name).includes(q))
      .map((i): Picked & { hint: string } => ({
        kind: "ingredient",
        id: i.id,
        name: i.name,
        hint: i.household_id ? "Twój produkt" : "produkt",
      }));
    const starts = (p: Picked) => (normalize(p.name).startsWith(q) ? 0 : 1);
    return [...products, ...recipes].sort((a, b) => starts(a) - starts(b) || a.name.localeCompare(b.name, "pl")).slice(0, 40);
  }, [catalog, query]);

  function pick(p: Picked) {
    setPicked(p);
    if (p.kind === "recipe") {
      setAmount("1");
      setUnit(SERVING_UNIT);
      return;
    }
    const ing = catalog?.ingredients.get(p.id);
    const u = ing?.default_unit ?? "g";
    setUnit(u);
    setAmount(String(ing?.snack_amount ?? (["g", "ml"].includes(u) ? 100 : 1)).replace(".", ","));
  }

  function pickSnack(o: SnackOption) {
    setPicked({ kind: o.kind, id: o.id, name: o.name });
    setAmount(String(o.amount).replace(".", ","));
    setUnit(o.unit);
  }

  function save() {
    const value = parseDecimal(amount);
    if (!picked || !value || value <= 0) return;
    start(async () => {
      await addMealItemLocal(household.id, {
        date,
        slot,
        position: snack ? position : 0,
        member_id: onlyMe && meId ? meId : null,
        ingredient_id: picked.kind === "ingredient" ? picked.id : null,
        recipe_id: picked.kind === "recipe" ? picked.id : null,
        amount: value,
        unit: picked.kind === "recipe" ? SERVING_UNIT : unit,
      });
      onClose();
    });
  }

  const where = snack ? (
    <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
      {SNACK_PLACES.map((label, i) => (
        <Chip key={label} active={position === i} onClick={() => setPosition(i)}>
          {label}
        </Chip>
      ))}
    </div>
  ) : null;
  const title = snack ? "Dodaj przekąskę" : `Dodaj do ${SLOT_TO[slot]}`;
  const newProduct = (
    <Button variant="secondary" className="w-full" onClick={() => setCreating(true)}>
      <Plus className="size-4" /> Nowy produkt, którego nie ma na liście
    </Button>
  );

  if (creating) {
    return (
      <Sheet
        title={
          <button className="flex items-center gap-1" onClick={() => setCreating(false)}>
            <ChevronLeft className="size-5" /> Własny produkt
          </button>
        }
        onClose={onClose}
      >
        <OwnFoodForm
          initialName={query}
          onCreated={(id, name, u) => {
            setCreating(false);
            // katalog odświeży się sam; ustawiamy wybór od razu
            setPicked({ kind: "ingredient", id, name });
            setUnit(u);
            setAmount(u === "g" ? "100" : "1");
          }}
        />
      </Sheet>
    );
  }

  if (picked) {
    const ing = picked.kind === "ingredient" ? catalog?.ingredients.get(picked.id) : undefined;
    const units = picked.kind === "recipe" ? [SERVING_UNIT] : ing ? unitsFor(ing) : [unit];
    const value = parseDecimal(amount);
    return (
      <Sheet
        title={
          <button className="flex items-center gap-1 text-left" onClick={() => setPicked(null)}>
            <ChevronLeft className="size-5 shrink-0" /> {picked.name}
          </button>
        }
        onClose={onClose}
      >
        <div className="space-y-4">
          {where}
          <AmountInput amount={amount} setAmount={setAmount} unit={unit} setUnit={setUnit} units={units} />
          {catalog && value ? (
            <MacroPreview
              macros={macrosFor(
                catalog,
                picked.kind === "recipe" ? { recipeId: picked.id } : { ingredientId: picked.id },
                value,
                picked.kind === "recipe" ? SERVING_UNIT : unit,
              )}
            />
          ) : null}
          {meId ? (
            <label className="flex min-h-12 items-center justify-between gap-3 rounded-2xl bg-surface-2 px-4 text-sm font-semibold">
              Tylko dla mnie
              <input type="checkbox" className="size-5 accent-[var(--accent)]" checked={onlyMe} onChange={(e) => setOnlyMe(e.target.checked)} />
            </label>
          ) : null}
          <Button className="w-full" size="lg" onClick={save} disabled={pending || !value}>
            <Plus className="size-5" /> Dodaj
          </Button>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title={title} onClose={onClose}>
      <div className="space-y-3">
        {where}
        <div className="relative">
          <Search className="pointer-events-none absolute left-4 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Szukaj produktu albo przepisu"
            className="pl-10"
          />
        </div>
        {!catalog ? (
          <div className="flex justify-center py-6">
            <Loader2 className="size-5 animate-spin text-muted" />
          </div>
        ) : query.trim() ? (
          <ul className="space-y-1">
            {results.map((r) => (
              <li key={`${r.kind}:${r.id}`}>
                <button
                  className="flex min-h-12 w-full items-center justify-between gap-3 rounded-2xl px-3 text-left transition active:bg-surface-2"
                  onClick={() => pick(r)}
                >
                  <span className="truncate font-medium">{r.name}</span>
                  <span className="shrink-0 text-xs text-muted">{r.hint}</span>
                </button>
              </li>
            ))}
            {results.length === 0 ? <li className="px-3 py-2 text-sm text-muted">Nic nie znaleziono.</li> : null}
          </ul>
        ) : snack ? (
          <>
            {newProduct}
            <p className="pt-1 text-xs font-bold uppercase tracking-wider text-muted">Twoje przekąski</p>
            <SnackList options={options} onPick={pickSnack} pending={pending} />
          </>
        ) : (
          <p className="px-1 text-sm text-muted">
            Np. serek do śniadania, pieczywo do kolacji. Wpisz nazwę albo dodaj nowy produkt z etykiety lub kodu kreskowego.
          </p>
        )}
        {snack && !query.trim() ? null : newProduct}
      </div>
    </Sheet>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "shrink-0 whitespace-nowrap rounded-full px-3 py-2 text-xs font-semibold transition",
        active ? "bg-accent text-accent-fg" : "bg-surface-2 text-fg",
      )}
    >
      {children}
    </button>
  );
}

/** Własne gotowe jedzenie (baton, jogurt, kanapka ze sklepu): wartości z etykiety na sztukę albo na 100 g. */
export function OwnFoodForm({ initialName, onCreated }: { initialName: string; onCreated: (id: string, name: string, unit: string) => void }) {
  const household = usePlanHousehold();
  const [form, setForm] = useState({
    name: initialName,
    department: "inne",
    per: "szt." as "szt." | "100 g",
    pieceGrams: "",
    kcal: "",
    protein: "",
    fat: "",
    carbs: "",
    snack: true,
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (k: "name" | "department" | "pieceGrams" | "kcal" | "protein" | "fat" | "carbs") =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  function fromOff(p: OffProduct) {
    const str = (n: number) => String(Math.round(n * 10) / 10).replace(".", ",");
    // sztuka/porcja z etykiety: wartości na sztukę, inaczej na 100 g
    const f = p.servingGrams ? p.servingGrams / 100 : 1;
    setForm((x) => ({
      ...x,
      name: offDisplayName(p),
      per: p.servingGrams ? "szt." : "100 g",
      pieceGrams: p.servingGrams ? str(p.servingGrams) : "",
      kcal: str(p.kcal * f),
      protein: str(p.protein * f),
      fat: str(p.fat * f),
      carbs: str(p.carbs * f),
    }));
  }

  function submit() {
    setError(null);
    const kcal = parseDecimal(form.kcal);
    if (kcal === null || kcal < 0) return setError("Podaj kcal z etykiety.");
    start(async () => {
      const res = await createOwnFoodLocal(household.id, {
        name: form.name,
        department: form.department,
        per: form.per,
        pieceGrams: parseDecimal(form.pieceGrams),
        kcal,
        protein: parseDecimal(form.protein) ?? 0,
        fat: parseDecimal(form.fat) ?? 0,
        carbs: parseDecimal(form.carbs) ?? 0,
        snack: form.snack,
      });
      if (res.error || !res.id) setError(res.error ?? "Nie udało się dodać produktu.");
      else onCreated(res.id, form.name.trim(), form.per === "szt." ? "szt." : "g");
    });
  }

  return (
    <div className="space-y-3">
      <Field label="Nazwa">
        <Input value={form.name} onChange={set("name")} maxLength={80} placeholder="np. Baton proteinowy albo kod kreskowy" />
      </Field>
      <OffSearch query={form.name} onPick={fromOff} />
      <div className="grid grid-cols-2 gap-1 rounded-full bg-surface-2 p-1">
        {(["szt.", "100 g"] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setForm((f) => ({ ...f, per: p }))}
            className={cn("h-10 rounded-full text-sm font-semibold", form.per === p ? "bg-surface shadow-soft" : "text-muted")}
          >
            {p === "szt." ? "Na sztukę" : "Na 100 g"}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-4 gap-2">
        {(
          [
            ["kcal", "kcal"],
            ["protein", "białko"],
            ["fat", "tłuszcz"],
            ["carbs", "węgle"],
          ] as const
        ).map(([k, label]) => (
          <label key={k} className="block">
            <Input inputMode="decimal" value={form[k]} onChange={set(k)} placeholder="0" className="px-2 text-center" />
            <span className="mt-1 block text-center text-[11px] text-muted">{label}</span>
          </label>
        ))}
      </div>
      {form.per === "szt." ? (
        <Field label="Waga 1 sztuki w gramach (opcjonalnie)">
          <Input inputMode="decimal" value={form.pieceGrams} onChange={set("pieceGrams")} placeholder="np. 45" />
        </Field>
      ) : null}
      <Field label="Dział sklepu">
        <Select value={form.department} onChange={set("department")}>
          {DEPARTMENTS.map((d) => (
            <option key={d.id} value={d.id}>
              {d.label}
            </option>
          ))}
        </Select>
      </Field>
      <label className="flex min-h-12 items-center justify-between gap-3 rounded-2xl bg-surface-2 px-4 text-sm font-semibold">
        <span>
          Proponuj jako przekąskę
          <span className="block text-xs font-normal text-muted">Planer dobierze go między posiłkami</span>
        </span>
        <input
          type="checkbox"
          className="size-5 accent-[var(--accent)]"
          checked={form.snack}
          onChange={(e) => setForm((f) => ({ ...f, snack: e.target.checked }))}
        />
      </label>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <Button className="w-full" size="lg" onClick={submit} disabled={pending || !form.name.trim()}>
        Zapisz produkt
      </Button>
    </div>
  );
}

/** Dodatek do posiłku do wyboru (np. naleśniki z twarogiem albo z dżemem). */
export function SideChip({
  entryId,
  side,
  sides,
  editable,
}: {
  entryId: string;
  side: SideOption;
  sides: SideOption[];
  editable: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const canSwitch = editable && sides.length > 1;
  const chip = (
    <>
      <span className="truncate">
        z: {side.name} <span className="font-normal opacity-80">{side.label}</span>
      </span>
      {canSwitch ? <ArrowLeftRight className="size-3 shrink-0" /> : null}
    </>
  );
  return (
    <>
      {canSwitch ? (
        <button
          onClick={() => setOpen(true)}
          className="inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full bg-surface-2 px-2.5 py-1 text-[11px] font-semibold text-fg ring-1 ring-border"
        >
          {chip}
        </button>
      ) : (
        <span className="inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full bg-surface-2 px-2.5 py-1 text-[11px] font-semibold">{chip}</span>
      )}
      {open ? (
        <Sheet title="Podawaj z" onClose={() => setOpen(false)}>
          <ul className="space-y-2">
            {sides.map((o) => (
              <li key={o.ingredientId}>
                <button
                  disabled={pending}
                  onClick={() =>
                    start(async () => {
                      await setEntrySideLocal(entryId, o.ingredientId);
                      setOpen(false);
                    })
                  }
                  className={cn(
                    "flex w-full items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition",
                    o.ingredientId === side.ingredientId ? "border-accent bg-accent-soft" : "border-border",
                  )}
                >
                  <span className="font-semibold">
                    {o.name} <span className="font-normal text-muted">{o.label}</span>
                  </span>
                  <span className="text-xs text-muted">
                    {Math.round(o.macros.kcal)} kcal · {Math.round(o.macros.protein)} g B
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      ) : null}
    </>
  );
}

function servingsLabel(n: number) {
  const v = String(n).replace(".", ",");
  if (n === 0) return "nie je";
  if (n === 1) return "1 porcja";
  return Number.isInteger(n) && n < 5 ? `${v} porcje` : `${v} porcji`;
}

/** Porcja przy daniu: dotknięcie zmienia, ile porcji zje każda osoba (0,5 – 4, albo wcale). */
export function ServingsButton({
  entryId,
  people,
  meId,
  editable,
}: {
  entryId: string;
  /** każda osoba: imię, ile porcji, gramy i kcal jej porcji */
  people: { id: string; name: string; servings: number; grams: number | null; kcal: number }[];
  meId?: string;
  editable: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const me = people.find((p) => p.id === meId) ?? people[0];
  if (!me) return null;
  const others = people.filter((p) => p !== me);
  const same = others.every((p) => p.servings === me.servings);
  const num = (n: number) => String(n).replace(".", ",");
  // krótko, żeby zmieściło się na telefonie: „1 porcja · 520 g” albo „Ty 1,5 · Ola 1”
  const label = same
    ? `${servingsLabel(me.servings)}${me.grams ? ` · ${me.grams} g` : ""}`
    : [me, ...others].map((p) => `${p === me && meId ? "Ty" : p.name} ${num(p.servings)}`).join(" · ");
  const cls = "inline-flex max-w-full items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-strong";
  if (!editable) return <span className={cls}>{label}</span>;
  return (
    <>
      <button className={cn(cls, "text-left")} onClick={() => setOpen(true)}>
        <span className="truncate">{label}</span>
        <Pencil className="size-3 shrink-0" />
      </button>
      {open ? (
        <Sheet title="Ile porcji?" onClose={() => setOpen(false)}>
          <ul className="space-y-3">
            {people.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 rounded-2xl bg-surface-2 p-3">
                <span className="min-w-0">
                  <span className="block font-semibold">{p.id === meId ? `${p.name} (Ty)` : p.name}</span>
                  <span className="text-xs text-muted">
                    {servingsLabel(p.servings)}
                    {p.servings > 0 ? ` · ${p.grams ? `${p.grams} g · ` : ""}${p.kcal} kcal` : ""}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-2">
                  <Button
                    variant="secondary"
                    size="icon"
                    aria-label="Mniej"
                    disabled={pending || p.servings <= 0}
                    onClick={() => start(() => setEntryServingsLocal(entryId, p.id, p.servings <= 0.5 ? 0 : p.servings - 0.5))}
                  >
                    <Minus className="size-4" />
                  </Button>
                  <span className="w-8 text-center text-lg font-bold tabular-nums">{String(p.servings).replace(".", ",")}</span>
                  <Button
                    variant="secondary"
                    size="icon"
                    aria-label="Więcej"
                    disabled={pending || p.servings >= 4}
                    onClick={() => start(() => setEntryServingsLocal(entryId, p.id, p.servings + 0.5))}
                  >
                    <Plus className="size-4" />
                  </Button>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs text-muted">
            Zmiana dotyczy tego posiłku. Domyślną liczbę porcji ustawisz w profilu domownika. Liczy się do kcal, gotowania i listy zakupów.
          </p>
        </Sheet>
      ) : null}
    </>
  );
}

/** Danie do ugotowania w dniu gotowania: przepis i „Ugotuj więcej” (porcje na zapas albo dla gości). */
export function CookChip({ item, editable }: { item: CookItem; editable: boolean }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const chip = (
    <>
      <span className="text-left">{item.name}</span>
      <span className="whitespace-nowrap text-muted">×{item.days}</span>
      {item.extra > 0 ? <span className="whitespace-nowrap text-cook">+{String(item.extra).replace(".", ",")} porc.</span> : null}
    </>
  );
  const cls = "inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs font-semibold shadow-soft";
  if (!editable) {
    return (
      <Link href={`/przepisy/${item.recipeId}`} className={cls}>
        {chip}
      </Link>
    );
  }
  const set = (n: number) => start(() => setCookExtraLocal(item.sessionId, item.recipeId, Math.max(0, Math.min(20, n))));
  return (
    <>
      <button type="button" className={cls} onClick={() => setOpen(true)}>
        {chip}
      </button>
      {open ? (
        <Sheet title={item.name} onClose={() => setOpen(false)}>
          <div className="space-y-4">
            <p className="text-sm text-muted">
              Gotujesz na {item.days} {item.days === 1 ? "posiłek" : "posiłki"} z planu. Możesz dorobić więcej na zapas albo dla gości.
            </p>
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface-2 p-3">
              <span>
                <span className="block font-semibold">Ugotuj więcej</span>
                <span className="text-xs text-muted">{item.extra > 0 ? `+${servingsLabel(item.extra)}` : "bez dodatkowych porcji"}</span>
              </span>
              <span className="flex items-center gap-2">
                <Button variant="secondary" size="icon" aria-label="Mniej" disabled={pending || item.extra <= 0} onClick={() => set(item.extra - 1)}>
                  <Minus className="size-4" />
                </Button>
                <span className="w-8 text-center text-lg font-bold tabular-nums">{String(item.extra).replace(".", ",")}</span>
                <Button variant="secondary" size="icon" aria-label="Więcej" disabled={pending || item.extra >= 20} onClick={() => set(item.extra + 1)}>
                  <Plus className="size-4" />
                </Button>
              </span>
            </div>
            <p className="text-xs text-muted">Dodatkowe porcje trafią na listę zakupów. Nie liczą się do Waszych kcal.</p>
            <Link href={`/przepisy/${item.recipeId}`} className={buttonClass("secondary", "md", "w-full")}>
              Otwórz przepis
            </Link>
          </div>
        </Sheet>
      ) : null}
    </>
  );
}

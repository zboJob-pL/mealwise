"use client";
import { useState, useTransition } from "react";
import { createIngredientLocal } from "@/lib/local/recipes";
import { DEPARTMENTS } from "@/lib/departments";
import { UNITS } from "@/lib/units";
import { parseDecimal } from "@/lib/parse";
import type { Ingredient } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Field, Input, Select } from "@/components/ui/field";
import { OffSearch } from "@/components/food/off-search";
import { offDisplayName, type OffProduct } from "@/lib/off";

export function NewIngredientForm({
  householdId,
  initialName,
  onCreated,
  onCancel,
}: {
  householdId: string;
  initialName: string;
  onCreated: (ingredient: Ingredient) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState({
    name: initialName,
    department: "inne",
    default_unit: "g",
    kcal: "",
    protein: "",
    fat: "",
    carbs: "",
    piece_grams: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const massUnit = ["g", "kg", "ml", "l"].includes(form.default_unit);

  function fromOff(p: OffProduct) {
    const str = (n: number) => String(n).replace(".", ",");
    setForm((f) => ({
      ...f,
      name: offDisplayName(p),
      kcal: str(p.kcal),
      protein: str(p.protein),
      fat: str(p.fat),
      carbs: str(p.carbs),
      piece_grams: p.servingGrams && !f.piece_grams ? str(p.servingGrams) : f.piece_grams,
    }));
  }

  function submit() {
    setError(null);
    start(async () => {
      const res = await createIngredientLocal(householdId, {
        name: form.name,
        department: form.department,
        default_unit: form.default_unit as (typeof UNITS)[number],
        kcal: parseDecimal(form.kcal),
        protein: parseDecimal(form.protein),
        fat: parseDecimal(form.fat),
        carbs: parseDecimal(form.carbs),
        piece_grams: massUnit || !form.piece_grams ? undefined : parseDecimal(form.piece_grams),
      });
      if (res.error || !res.ingredient) setError(res.error ?? "Błąd");
      else onCreated(res.ingredient);
    });
  }

  return (
    <div className="space-y-3 rounded-2xl border border-accent/40 bg-accent-soft/40 p-3">
      <p className="text-sm font-semibold">Nowy produkt w katalogu Twojego domu</p>
      <Field label="Nazwa">
        <Input value={form.name} onChange={set("name")} maxLength={80} />
      </Field>
      <OffSearch query={form.name} onPick={fromOff} />
      <div className="grid grid-cols-2 gap-2">
        <Field label="Dział sklepu">
          <Select value={form.department} onChange={set("department")}>
            {DEPARTMENTS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Jednostka">
          <Select value={form.default_unit} onChange={set("default_unit")}>
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      {!massUnit ? (
        <Field label={`Ile gramów waży 1 ${form.default_unit}?`} hint="Potrzebne do liczenia kalorii.">
          <Input inputMode="decimal" value={form.piece_grams} onChange={set("piece_grams")} placeholder="np. 120" />
        </Field>
      ) : null}
      <div>
        <p className="mb-1.5 text-sm font-medium text-muted">Wartości na 100 g (z etykiety, opcjonalnie)</p>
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
      </div>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      <div className="flex gap-2">
        <Button type="button" size="sm" onClick={submit} disabled={pending || !form.name.trim()}>
          Dodaj produkt
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>
          Anuluj
        </Button>
      </div>
    </div>
  );
}

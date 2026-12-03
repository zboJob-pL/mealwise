"use client";
import { useState, useTransition } from "react";
import { Home, Loader2, Package, X } from "lucide-react";
import { setIngredientPackage, setIngredientPantry } from "@/app/actions/shopping";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import type { Item } from "./shopping-list";

const PACKAGE_UNITS = ["g", "kg", "ml", "l", "szt."] as const;

/** Opcje pozycji listy: mam w domu, zawsze mam w domu, rozmiar opakowania. */
export function ItemMenu({
  item,
  onClose,
  onHave,
  onDone,
}: {
  item: Item;
  onClose: () => void;
  onHave: () => void;
  onDone: () => void;
}) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [unit, setUnit] = useState<(typeof PACKAGE_UNITS)[number]>("g");
  const hasIngredient = Boolean(item.ingredient_id && !item.manual);

  function savePackage() {
    const value = Number(amount.replace(",", "."));
    if (!Number.isFinite(value) || value <= 0) return setError("Podaj rozmiar, np. 700 g albo 1 l.");
    start(async () => {
      const res = await setIngredientPackage(item.ingredient_id!, { amount: value, unit });
      if (res.error) setError(res.error);
      else onDone();
    });
  }

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onClose}>
      <div
        className="pb-safe w-full max-w-md space-y-4 rounded-t-3xl bg-surface p-5 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-label={item.name}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-lg font-bold">{item.name}</h3>
            {item.quantity ? (
              <p className="text-sm text-muted">
                Kupić: {item.quantity}
                {item.need ? ` · potrzeba ${item.need}` : ""}
              </p>
            ) : null}
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} aria-label="Zamknij">
            <X className="size-5" />
          </Button>
        </div>

        <Button size="lg" className="w-full" onClick={onHave}>
          <Home className="size-5" />
          Mam w domu
        </Button>

        {hasIngredient ? (
          <>
            <button
              className="flex min-h-12 w-full items-center justify-between rounded-2xl bg-surface-2 px-4 text-left text-sm font-semibold disabled:opacity-50"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  const res = await setIngredientPantry(item.ingredient_id!, true);
                  if (res.error) setError(res.error);
                  else onDone();
                })
              }
            >
              <span>
                Zawsze mam w domu
                <span className="block text-xs font-normal text-muted">Będzie w sekcji „Sprawdź w domu”, nie na liście</span>
              </span>
              {pending ? <Loader2 className="size-4 animate-spin" /> : null}
            </button>

            <div className="space-y-2 rounded-2xl bg-surface-2 p-4">
              <p className="flex items-center gap-2 text-sm font-semibold">
                <Package className="size-4 text-accent" /> Opakowanie w sklepie
              </p>
              <p className="text-xs text-muted">Lista zaokrągli zakup w górę do całych opakowań.</p>
              <div className="grid grid-cols-[minmax(0,1fr)_5.5rem_auto] gap-2">
                <Input
                  inputMode="decimal"
                  placeholder="np. 700"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  aria-label="Rozmiar opakowania"
                  className="bg-surface"
                />
                <Select
                  value={unit}
                  onChange={(e) => setUnit(e.target.value as (typeof PACKAGE_UNITS)[number])}
                  aria-label="Jednostka"
                  className="w-24 shrink-0 bg-surface"
                >
                  {PACKAGE_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </Select>
                <Button onClick={savePackage} disabled={pending || !amount} className="shrink-0">
                  Zapisz
                </Button>
              </div>
            </div>
          </>
        ) : null}
        {error ? <p className="text-sm text-danger">{error}</p> : null}
      </div>
    </div>
  );
}

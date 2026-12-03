"use client";
import { useEffect, useRef, useState } from "react";
import { Plus, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { departmentLabel } from "@/lib/departments";
import type { Ingredient } from "@/lib/types";
import { Input } from "@/components/ui/field";
import { NewIngredientForm } from "./new-ingredient-form";

export function IngredientPicker({ onPick }: { onPick: (ingredient: Ingredient) => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Ingredient[]>([]);
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState<string | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const term = q.trim();
    if (!term) return;
    let cancelled = false;
    const t = setTimeout(async () => {
      const escaped = term.replace(/[%_\\]/g, (c) => `\\${c}`);
      const { data } = await createClient()
        .from("ingredients")
        .select("*, unit_conversions(unit, grams)")
        .ilike("name", `%${escaped}%`)
        .order("name")
        .limit(8);
      if (!cancelled) setResults((data as Ingredient[]) ?? []);
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [q]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  function pick(ing: Ingredient) {
    onPick(ing);
    setQ("");
    setResults([]);
    setOpen(false);
  }

  if (creating !== null) {
    return (
      <NewIngredientForm
        initialName={creating}
        onCancel={() => setCreating(null)}
        onCreated={(ing) => {
          setCreating(null);
          pick(ing);
        }}
      />
    );
  }

  const exact = results.some((r) => r.name.toLowerCase() === q.trim().toLowerCase());

  return (
    <div ref={boxRef} className="relative">
      <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
      <Input
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          if (!e.target.value.trim()) setResults([]);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (results[0]) pick(results[0]);
          }
        }}
        placeholder="Dodaj składnik, np. kurczak"
        className="pl-10"
        aria-label="Szukaj składnika"
      />
      {open && q.trim() ? (
        <ul className="absolute inset-x-0 top-full z-20 mt-1.5 max-h-80 overflow-auto rounded-2xl border border-border bg-surface p-1 shadow-xl">
          {results.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => pick(r)}
                className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-surface-2"
              >
                <span className="font-medium">{r.name}</span>
                <span className="shrink-0 text-xs text-muted">
                  {departmentLabel(r.department)} · {Math.round(Number(r.kcal))} kcal/100 g
                </span>
              </button>
            </li>
          ))}
          {!exact ? (
            <li>
              <button
                type="button"
                onClick={() => setCreating(q.trim())}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2.5 text-left font-medium text-accent hover:bg-surface-2"
              >
                <Plus className="size-4" />
                Dodaj nowy produkt „{q.trim()}”
              </button>
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  );
}

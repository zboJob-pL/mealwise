"use client";
import { useState, useTransition } from "react";
import { Loader2, ScanSearch } from "lucide-react";
import { searchOff, type OffProduct } from "@/lib/off";

/**
 * Wartości z etykiety z Open Food Facts (otwarta baza produktów ze sklepów, wymaga internetu).
 * Szuka po nazwie albo kodzie kreskowym dopiero po dotknięciu przycisku.
 */
export function OffSearch({ query, onPick }: { query: string; onPick: (p: OffProduct) => void }) {
  const [results, setResults] = useState<OffProduct[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function run() {
    setError(null);
    start(async () => {
      const res = await searchOff(query);
      if (res.error) {
        setError(res.error);
        setResults(null);
      } else setResults(res.products ?? []);
    });
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={run}
        disabled={pending || query.trim().length < 2}
        className="flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-accent/50 px-3 text-sm font-semibold text-accent-strong transition active:bg-accent-soft disabled:opacity-50"
      >
        {pending ? <Loader2 className="size-4 animate-spin" /> : <ScanSearch className="size-4" />}
        Uzupełnij z Open Food Facts
      </button>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {results ? (
        results.length === 0 ? (
          <p className="text-sm text-muted">Nic nie znaleziono. Spróbuj krócej, np. sama nazwa i marka, albo wpisz kod kreskowy.</p>
        ) : (
          <ul className="max-h-64 space-y-1 overflow-y-auto rounded-2xl bg-surface-2 p-1">
            {results.map((p) => (
              <li key={`${p.code}|${p.name}`}>
                <button
                  type="button"
                  onClick={() => {
                    onPick(p);
                    setResults(null);
                  }}
                  className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left transition active:bg-surface"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{p.name}</span>
                    <span className="block truncate text-xs text-muted">{[p.brand, p.quantity].filter(Boolean).join(" · ")}</span>
                  </span>
                  <span className="shrink-0 text-right text-xs text-muted">
                    <span className="block font-semibold text-fg">{p.kcal} kcal</span>
                    {p.protein} g B / 100 g
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )
      ) : null}
      <p className="text-[11px] text-muted">Dane z etykiet od społeczności Open Food Facts. Sprawdź z opakowaniem.</p>
    </div>
  );
}

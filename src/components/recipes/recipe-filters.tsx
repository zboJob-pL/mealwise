"use client";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { cn } from "@/lib/cn";
import { Input } from "@/components/ui/field";

const FILTERS = [
  { id: "praca", label: "🥡 Do pracy" },
  { id: "szybkie", label: "⚡ Do 20 min" },
  { id: "bialko", label: "💪 Białkowe" },
  { id: "sniadanie", label: "🍳 Śniadania" },
  { id: "obiad", label: "🍛 Obiady" },
  { id: "kolacja", label: "🥗 Kolacje" },
  { id: "przekaska", label: "🥤 Przekąski" },
];

export function RecipeFilters({ q, active }: { q: string; active: string[] }) {
  const params = useSearchParams();
  const [term, setTerm] = useState(q);

  /** Filtry działają na lokalnych danych: zmieniamy tylko adres, bez zapytania do serwera (działa offline). */
  function push(next: URLSearchParams) {
    window.history.replaceState(null, "", `/przepisy${next.size ? `?${next}` : ""}`);
  }

  useEffect(() => {
    if (term === q) return;
    const t = setTimeout(() => {
      const next = new URLSearchParams(params);
      if (term.trim()) next.set("q", term.trim());
      else next.delete("q");
      push(next);
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [term]);

  function toggle(id: string) {
    const next = new URLSearchParams(params);
    const current = next.getAll("f");
    next.delete("f");
    (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]).forEach((x) => next.append("f", x));
    push(next);
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
        <Input
          type="search"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
          placeholder="Szukaj przepisu"
          className="pl-10"
          aria-label="Szukaj przepisu"
        />
      </div>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 no-scrollbar md:mx-0 md:flex-wrap md:px-0">
        {FILTERS.map((f) => {
          const on = active.includes(f.id);
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => toggle(f.id)}
              className={cn(
                "min-h-10 shrink-0 rounded-full px-4 text-sm font-semibold transition active:scale-95",
                on ? "bg-accent text-accent-fg shadow-accent" : "bg-surface text-fg shadow-soft",
              )}
              aria-pressed={on}
            >
              {f.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

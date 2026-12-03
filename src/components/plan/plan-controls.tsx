"use client";
import { useState, useTransition } from "react";
import { Loader2, Lock, LockOpen, RefreshCw, X } from "lucide-react";
import { alternativesLocal, setDayLockedLocal, swapEntryLocal } from "@/lib/local/plan";
import { usePlanHousehold } from "./plan-context";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/field";

type Alternatives = Awaited<ReturnType<typeof alternativesLocal>>;

export function SwapButton({ entryId }: { entryId: string }) {
  const household = usePlanHousehold();
  const [open, setOpen] = useState(false);
  const [data, setData] = useState<Alternatives | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function load() {
    setOpen(true);
    setError(null);
    start(async () => setData(await alternativesLocal(entryId, household.id, household.max_prep_minutes)));
  }

  function choose(recipeId: string) {
    start(async () => {
      const res = await swapEntryLocal(entryId, recipeId);
      if (res.error) setError(res.error);
      else setOpen(false);
    });
  }

  return (
    <>
      <Button variant="ghost" size="sm" onClick={load} aria-label="Inne danie" className="text-muted">
        <RefreshCw className="size-4" />
        <span className="hidden sm:inline">Inne</span>
      </Button>
      {open ? (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={() => setOpen(false)}>
          <div
            className="pb-safe w-full max-w-md rounded-t-3xl bg-surface p-5 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Wybierz inne danie"
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-lg font-semibold">Inne danie</h3>
              <Button variant="ghost" size="icon" onClick={() => setOpen(false)} aria-label="Zamknij">
                <X className="size-5" />
              </Button>
            </div>
            {!data ? (
              <div className="flex justify-center py-8">
                <Loader2 className="size-6 animate-spin text-muted" />
              </div>
            ) : data.suggestions.length === 0 ? (
              <p className="py-4 text-muted">Brak innych pasujących przepisów. Dodaj więcej dań w Przepisach.</p>
            ) : (
              <div className="space-y-3 pb-2">
                {data.days && data.days > 1 ? (
                  <p className="text-sm text-muted">Zamiana obejmie {data.days} posiłki z tej sesji gotowania.</p>
                ) : null}
                <ul className="space-y-2">
                  {data.suggestions.map((s) => (
                    <li key={s.id}>
                      <button
                        className="flex w-full items-center justify-between rounded-2xl border border-border px-4 py-3 text-left font-medium transition hover:border-accent hover:bg-accent-soft disabled:opacity-50"
                        onClick={() => choose(s.id)}
                        disabled={pending}
                      >
                        {s.name}
                        <span className="text-sm font-normal text-muted">{s.prepMinutes} min</span>
                      </button>
                    </li>
                  ))}
                </ul>
                {data.all.length > data.suggestions.length ? (
                  <Select defaultValue="" onChange={(e) => e.target.value && choose(e.target.value)} disabled={pending} aria-label="Wybierz z listy">
                    <option value="">Wybierz z listy…</option>
                    {data.all.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </Select>
                ) : null}
                {error ? <p className="text-sm text-danger">{error}</p> : null}
              </div>
            )}
          </div>
        </div>
      ) : null}
    </>
  );
}

export function LockDayButton({ date, locked }: { date: string; locked: boolean }) {
  const household = usePlanHousehold();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={() => start(() => setDayLockedLocal(household.id, date, !locked))}
      className={locked ? "text-accent" : "text-muted"}
      aria-label={locked ? "Odblokuj dzień" : "Zablokuj dzień"}
      title={locked ? "Dzień zablokowany: ponowne układanie go nie zmieni" : "Zablokuj, żeby ponowne układanie nie zmieniło tego dnia"}
    >
      {locked ? <Lock className="size-4" /> : <LockOpen className="size-4" />}
    </Button>
  );
}

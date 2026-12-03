"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { ChefHat, Loader2, Minus, Plus, Sparkles } from "lucide-react";
import { generatePlanLocal } from "@/lib/local/plan";
import { usePlanHousehold } from "./plan-context";
import { cn } from "@/lib/cn";
import { addDays, dateRange, diffDays, formatDayPL } from "@/lib/dates";
import { MAX_PLAN_DAYS, sessionLength } from "@/lib/planner";
import { Button } from "@/components/ui/button";

const QUICK_DAYS = [3, 5, 7];

/** Układanie planu od wybranego dnia na wybraną liczbę dni. */
export function PlanGenerator({
  today,
  defaultStart,
  plannedUntil,
  cookEveryDays,
  onDone,
}: {
  today: string;
  defaultStart: string;
  /** ostatni zaplanowany dzień (do ostrzeżenia, że dni zostaną ułożone od nowa) */
  plannedUntil: string | null;
  cookEveryDays: number;
  onDone?: () => void;
}) {
  const household = usePlanHousehold();
  const [start, setStart] = useState(defaultStart);
  const [days, setDays] = useState(7);
  const [pending, startTransition] = useTransition();
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const selectedRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    // Tylko poziomo, w obrębie paska dni: strona nie może przy tym przewinąć się w dół.
    const el = selectedRef.current;
    const row = el?.parentElement;
    if (el && row) row.scrollLeft = el.offsetLeft - row.offsetLeft - (row.clientWidth - el.clientWidth) / 2;
  }, []);

  const end = addDays(start, days - 1);
  const startOptions = dateRange(today, 8);
  const overlap = plannedUntil && start <= plannedUntil ? (end < plannedUntil ? end : plannedUntil) : null;
  const cookings = Math.ceil(days / sessionLength(cookEveryDays));

  function run() {
    startTransition(async () => {
      const res = await generatePlanLocal(household, start, days);
      setError(res.error ?? null);
      setWarnings(res.warnings ?? []);
      if (!res.error) onDone?.();
    });
  }

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <p className="px-1 text-sm font-bold">Od kiedy</p>
        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 py-1">
          {startOptions.map((d) => {
            const on = d === start;
            const label = d === today ? "Dziś" : diffDays(d, today) === 1 ? "Jutro" : formatDayPL(d, { weekday: "short" }).replace(".", "");
            return (
              <button
                key={d}
                ref={on ? selectedRef : undefined}
                type="button"
                onClick={() => setStart(d)}
                aria-pressed={on}
                className={cn(
                  "flex min-h-16 min-w-16 shrink-0 flex-col items-center justify-center rounded-2xl px-3 text-xs font-semibold transition active:scale-95",
                  on ? "bg-accent text-accent-fg shadow-accent" : "bg-surface-2 text-fg",
                )}
              >
                <span className={cn("capitalize", on ? "text-accent-fg/85" : "text-muted")}>{label}</span>
                <span className="text-base font-extrabold tabular-nums">{Number(d.slice(8))}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="space-y-2">
        <p className="px-1 text-sm font-bold">Na ile dni</p>
        <div className="flex items-center gap-2">
          {QUICK_DAYS.map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setDays(n)}
              aria-pressed={days === n}
              className={cn(
                "min-h-12 flex-1 rounded-2xl text-sm font-bold transition active:scale-95",
                days === n ? "bg-accent text-accent-fg shadow-accent" : "bg-surface-2",
              )}
            >
              {n} dni
            </button>
          ))}
          <div className="flex items-center gap-1 rounded-2xl bg-surface-2 p-1">
            <button
              type="button"
              aria-label="Mniej dni"
              onClick={() => setDays((d) => Math.max(1, d - 1))}
              className="flex size-10 items-center justify-center rounded-xl bg-surface shadow-soft active:scale-95"
            >
              <Minus className="size-4" />
            </button>
            <span className="w-7 text-center text-sm font-extrabold tabular-nums">{days}</span>
            <button
              type="button"
              aria-label="Więcej dni"
              onClick={() => setDays((d) => Math.min(MAX_PLAN_DAYS, d + 1))}
              className="flex size-10 items-center justify-center rounded-xl bg-surface shadow-soft active:scale-95"
            >
              <Plus className="size-4" />
            </button>
          </div>
        </div>
      </div>

      <div className="rounded-2xl bg-accent-soft px-4 py-3 text-sm">
        <p className="font-semibold text-accent-strong">
          {formatDayPL(start, { weekday: "short", day: "numeric", month: "short" })} –{" "}
          {formatDayPL(end, { weekday: "short", day: "numeric", month: "short" })}
        </p>
        <p className="mt-0.5 flex items-center gap-1.5 text-muted">
          <ChefHat className="size-4" />
          {cookings === 1 ? "1 gotowanie" : `około ${cookings} ${cookings < 5 ? "gotowania" : "gotowań"}`}, jedzenie maks. 3 dni w lodówce
        </p>
        {overlap ? (
          <p className="mt-1 text-muted">
            Dni do {formatDayPL(overlap, { day: "numeric", month: "short" })} są już zaplanowane i zostaną ułożone od nowa
            (zablokowane zostają).
          </p>
        ) : null}
      </div>

      <Button size="lg" className="w-full" onClick={run} disabled={pending}>
        {pending ? <Loader2 className="size-5 animate-spin" /> : <Sparkles className="size-5" />}
        Ułóż plan na {days} {days === 1 ? "dzień" : "dni"}
      </Button>
      {error ? <p className="text-sm text-danger">{error}</p> : null}
      {warnings.length > 0 ? (
        <ul className="space-y-1 rounded-2xl bg-warn/10 px-3 py-2 text-sm text-warn">
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

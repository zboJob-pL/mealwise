import Link from "next/link";
import { ChefHat, Microwave } from "lucide-react";
import { cn } from "@/lib/cn";
import { diffDays, formatDayPL } from "@/lib/dates";
import type { PlanEntryRow } from "@/lib/plan-data";
import { Card } from "@/components/ui/card";
import { LockDayButton, SwapButton } from "./plan-controls";

const SLOTS = [
  { id: "sniadanie", label: "Śniadanie" },
  { id: "obiad", label: "Obiad" },
  { id: "kolacja", label: "Kolacja" },
] as const;

export type CookItem = { recipeId: string; name: string; days: number };

export function DayCard({
  date,
  entries,
  cooking,
  today,
  planId,
  editable,
}: {
  date: string;
  entries: PlanEntryRow[];
  cooking: CookItem[];
  today: string;
  planId?: string;
  editable?: boolean;
}) {
  const isToday = date === today;
  const isPast = date < today;
  const locked = entries.length > 0 && entries.every((e) => e.locked);
  const label = isToday ? "Dziś" : diffDays(date, today) === 1 ? "Jutro" : null;

  return (
    <Card className={cn("overflow-hidden", isToday && "ring-2 ring-accent/50", isPast && "opacity-60")}>
      <div className="flex items-center justify-between gap-2 px-4 pb-1 pt-3">
        <div className="flex items-baseline gap-2">
          <h2 className="font-semibold capitalize">{formatDayPL(date, { weekday: "long" })}</h2>
          <span className="text-sm text-muted">{formatDayPL(date, { day: "numeric", month: "long" })}</span>
          {label ? <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-fg">{label}</span> : null}
        </div>
        {editable && planId && entries.length > 0 && !isPast ? (
          <LockDayButton planId={planId} date={date} locked={locked} />
        ) : null}
      </div>

      {cooking.length > 0 ? (
        <div className="mx-3 mt-2 rounded-xl bg-cook-soft px-3 py-2.5">
          <p className="flex items-center gap-1.5 text-sm font-semibold text-cook">
            <ChefHat className="size-4" />
            Dzień gotowania
          </p>
          <ul className="mt-1 space-y-0.5 text-sm">
            {cooking.map((c) => (
              <li key={c.recipeId}>
                <Link href={`/przepisy/${c.recipeId}`} className="font-medium hover:underline">
                  {c.name}
                </Link>
                <span className="text-muted"> · {c.days === 1 ? "na 1 posiłek" : `na ${c.days} posiłki`}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <ul className="divide-y divide-border px-4 pb-1">
        {SLOTS.map((slot) => {
          const entry = entries.find((e) => e.slot === slot.id);
          return (
            <li key={slot.id} className="flex items-center gap-3 py-2.5">
              <span className="w-[4.5rem] shrink-0 text-[11px] font-medium uppercase tracking-wide text-muted sm:w-24">{slot.label}</span>
              <div className="min-w-0 flex-1">
                {entry?.recipe ? (
                  <Link href={`/przepisy/${entry.recipe.id}`} className="flex items-center gap-1.5 font-medium">
                    <span className="line-clamp-2 leading-snug">{entry.recipe.name}</span>
                    {slot.id === "obiad" && entry.recipe.fits_container ? (
                      <Microwave className="size-3.5 shrink-0 text-accent" />
                    ) : null}
                  </Link>
                ) : (
                  <span className="text-sm text-muted">—</span>
                )}
                {entry?.recipe ? (
                  <p className="text-xs text-muted">
                    {Math.round(Number(entry.recipe.kcal_per_serving))} kcal ·{" "}
                    {Math.round(Number(entry.recipe.protein_per_serving))} g białka
                    {entry.session && entry.session.cook_date !== date
                      ? ` · ugotowane ${formatDayPL(entry.session.cook_date, { weekday: "short" })}`
                      : ""}
                  </p>
                ) : null}
              </div>
              {editable && entry && !isPast && !entry.locked ? <SwapButton entryId={entry.id} /> : null}
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

/** Co ugotować w danym dniu: dania z sesji, której dniem gotowania jest `date`. */
export function cookingFor(date: string, entries: PlanEntryRow[]): CookItem[] {
  const map = new Map<string, CookItem>();
  for (const e of entries) {
    if (e.session?.cook_date !== date || !e.recipe) continue;
    const item = map.get(e.recipe.id) ?? { recipeId: e.recipe.id, name: e.recipe.name, days: 0 };
    item.days++;
    map.set(e.recipe.id, item);
  }
  return [...map.values()];
}

import Link from "next/link";
import { ChefHat, Microwave } from "lucide-react";
import { cn } from "@/lib/cn";
import { diffDays, formatDayPL } from "@/lib/dates";
import type { PlanEntryRow } from "@/lib/plan-data";
import type { MemberDay } from "@/lib/portions";
import { Card } from "@/components/ui/card";
import { RecipeThumb } from "@/components/food/recipe-thumb";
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
  portions,
  photos = {},
  meId,
}: {
  date: string;
  entries: PlanEntryRow[];
  cooking: CookItem[];
  today: string;
  planId?: string;
  editable?: boolean;
  portions?: MemberDay[];
  photos?: Record<string, string>;
  /** id zalogowanego domownika: jego porcja jest wyróżniona */
  meId?: string;
}) {
  const isToday = date === today;
  const isPast = date < today;
  const locked = entries.length > 0 && entries.every((e) => e.locked);
  const label = isToday ? "Dziś" : diffDays(date, today) === 1 ? "Jutro" : null;
  const showPortions = portions && portions.length > 0;

  return (
    <Card id={`dzien-${date}`} className={cn("scroll-mt-24 overflow-hidden", isToday && "ring-2 ring-accent", isPast && "opacity-60")}>
      <div className="flex items-center justify-between gap-2 px-4 pt-4">
        <div className="flex min-w-0 items-center gap-2">
          <h2 className="text-lg font-bold capitalize tracking-tight">{formatDayPL(date, { weekday: "long" })}</h2>
          <span className="text-sm text-muted">{formatDayPL(date, { day: "numeric", month: "long" })}</span>
          {label ? (
            <span className="rounded-full bg-accent px-2.5 py-0.5 text-xs font-bold text-accent-fg">{label}</span>
          ) : null}
        </div>
        {editable && planId && entries.length > 0 && !isPast ? (
          <LockDayButton planId={planId} date={date} locked={locked} />
        ) : null}
      </div>

      {cooking.length > 0 ? (
        <div className="mx-4 mt-3 flex gap-3 rounded-2xl bg-cook-soft p-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-cook text-white">
            <ChefHat className="size-5" />
          </div>
          <div className="min-w-0">
            <p className="font-bold text-cook">Dzień gotowania</p>
            <ul className="mt-1.5 flex flex-wrap gap-1.5">
              {cooking.map((c) => (
                <li key={c.recipeId}>
                  <Link
                    href={`/przepisy/${c.recipeId}`}
                    className="inline-flex items-center gap-1 rounded-full bg-surface px-2.5 py-1 text-xs font-semibold shadow-soft"
                  >
                    {c.name}
                    <span className="text-muted">×{c.days}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      ) : null}

      <ul className="space-y-1 p-2">
        {SLOTS.map((slot) => {
          const entry = entries.find((e) => e.slot === slot.id);
          const recipe = entry?.recipe;
          const mine = showPortions
            ? (portions.find((p) => p.memberId === meId) ?? portions[0]).meals.find((m) => m.slot === slot.id)
            : undefined;
          return (
            <li key={slot.id} className="flex items-center gap-3 rounded-2xl p-2">
              {recipe ? (
                <Link href={`/przepisy/${recipe.id}`} className="shrink-0">
                  <RecipeThumb
                    name={recipe.name}
                    tags={recipe.tags}
                    photoUrl={recipe.photo_path ? photos[recipe.photo_path] : null}
                    className="size-16 rounded-2xl"
                    emojiClassName="text-3xl"
                  />
                </Link>
              ) : (
                <div className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-surface-2 text-muted">—</div>
              )}
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold uppercase tracking-wider text-accent">{slot.label}</p>
                {recipe ? (
                  <>
                    <Link href={`/przepisy/${recipe.id}`} className="line-clamp-2 font-semibold leading-snug">
                      {recipe.name}
                    </Link>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                      <span className="font-semibold text-fg/80">
                        {mine ? mine.kcal : Math.round(Number(recipe.kcal_per_serving))} kcal
                      </span>
                      <span>{mine ? mine.protein : Math.round(Number(recipe.protein_per_serving))} g białka</span>
                      {slot.id === "obiad" && recipe.fits_container ? (
                        <span className="inline-flex items-center gap-0.5">
                          <Microwave className="size-3.5" /> do pracy
                        </span>
                      ) : null}
                      {entry.session && entry.session.cook_date !== date ? (
                        <span>z {formatDayPL(entry.session.cook_date, { weekday: "short" })}</span>
                      ) : null}
                    </p>
                    {showPortions && portions.length > 1 ? (
                      <p className="mt-1 flex flex-wrap gap-1">
                        {portions.map((p) => {
                          const m = p.meals.find((x) => x.slot === slot.id);
                          if (!m) return null;
                          return (
                            <span
                              key={p.memberId}
                              className={cn(
                                "rounded-full px-2 py-0.5 text-[11px] font-semibold",
                                p.memberId === meId ? "bg-accent-soft text-accent-strong" : "bg-surface-2 text-muted",
                              )}
                            >
                              {p.name} {m.grams ? `${m.grams} g` : `×${p.factor.toLocaleString("pl-PL")}`}
                            </span>
                          );
                        })}
                      </p>
                    ) : null}
                  </>
                ) : (
                  <p className="text-sm text-muted">Nic nie zaplanowano</p>
                )}
              </div>
              {editable && entry && !isPast && !entry.locked ? <SwapButton entryId={entry.id} /> : null}
            </li>
          );
        })}
      </ul>
      {portions && portions.some((p) => p.targets || p.snacks.length) ? <PortionSummary portions={portions} /> : null}
    </Card>
  );
}

function PortionSummary({ portions }: { portions: MemberDay[] }) {
  return (
    <div className="space-y-3 border-t border-border px-4 py-3.5">
      {portions.map((p) => {
        const snacks = groupSnacks(p.snacks);
        const pct = p.targets ? Math.min(100, Math.round((p.total.kcal / p.targets.kcal) * 100)) : 0;
        return (
          <div key={p.memberId}>
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="font-semibold">{p.name}</span>
              {p.targets ? (
                <span className="text-xs tabular-nums text-muted">
                  <span className="font-semibold text-fg">{p.total.kcal}</span> / {p.targets.kcal} kcal ·{" "}
                  {p.total.protein}/{p.targets.protein} g białka
                </span>
              ) : (
                <span className="text-xs text-muted">porcja standardowa</span>
              )}
            </div>
            {p.targets ? (
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-surface-2">
                <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
              </div>
            ) : null}
            {snacks.length > 0 ? <p className="mt-1 text-xs text-muted">Przekąski: {snacks.join(", ")}</p> : null}
          </div>
        );
      })}
    </div>
  );
}

function groupSnacks(snacks: MemberDay["snacks"]) {
  const counts = new Map<string, { label: string; n: number }>();
  for (const s of snacks) {
    const c = counts.get(s.id) ?? { label: `${s.name} ${s.amount}`, n: 0 };
    c.n++;
    counts.set(s.id, c);
  }
  return [...counts.values()].map((c) => (c.n > 1 ? `${c.label} ×${c.n}` : c.label));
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

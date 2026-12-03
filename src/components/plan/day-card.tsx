import { Fragment } from "react";
import Link from "next/link";
import { ChefHat, Cookie, Microwave } from "lucide-react";
import { cn } from "@/lib/cn";
import { diffDays, formatDayPL } from "@/lib/dates";
import type { PlanEntryRow } from "@/lib/plan-view";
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
  editable,
  portions,
  photos = {},
  meId,
  snackSlots = 1,
}: {
  date: string;
  entries: PlanEntryRow[];
  cooking: CookItem[];
  today: string;
  editable?: boolean;
  portions?: MemberDay[];
  photos?: Record<string, string>;
  /** id zalogowanego domownika: jego porcja jest wyróżniona */
  meId?: string;
  /** ile wierszy przekąsek między posiłkami (ustawienie gospodarstwa) */
  snackSlots?: number;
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
        {editable && entries.length > 0 && !isPast ? (
          <LockDayButton date={date} locked={locked} />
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
        {SLOTS.map((slot, slotIndex) => {
          const entry = entries.find((e) => e.slot === slot.id);
          const recipe = entry?.recipe;
          const mine = showPortions
            ? (portions.find((p) => p.memberId === meId) ?? portions[0]).meals.find((m) => m.slot === slot.id)
            : undefined;
          return (
            <Fragment key={slot.id}>
              <li className="flex items-center gap-3 rounded-2xl p-2">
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
                      {mine?.grams ? (
                        <p className="mt-1">
                          <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent-strong">
                            Porcja {mine.grams} g{showPortions && portions.length > 1 ? " · dla każdego" : ""}
                          </span>
                        </p>
                      ) : null}
                    </>
                  ) : (
                    <p className="text-sm text-muted">Nic nie zaplanowano</p>
                  )}
                </div>
                {editable && entry && !isPast && !entry.locked ? <SwapButton entryId={entry.id} /> : null}
              </li>
              {showPortions && slotIndex < snackSlots ? <SnackRow portions={portions} index={slotIndex} meId={meId} /> : null}
            </Fragment>
          );
        })}
      </ul>
      {portions && portions.some((p) => p.targets) ? <PortionSummary portions={portions} /> : null}
    </Card>
  );
}

/** Przekąska między posiłkami jak zwykły posiłek: dobierana tylko, gdy brakuje do celu. */
function SnackRow({ portions, index, meId }: { portions: MemberDay[]; index: number; meId?: string }) {
  const withSnack = portions.filter((p) => p.snacks.length > index);
  const first = withSnack[0]?.snacks[index];
  const sameForAll =
    first && withSnack.length === portions.length && withSnack.every((p) => p.snacks[index].id === first.id);
  return (
    <li className="flex items-center gap-3 rounded-2xl p-2">
      <div className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-surface-2 text-muted">
        <Cookie className="size-6" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-bold uppercase tracking-wider text-accent">Przekąska</p>
        {withSnack.length === 0 ? (
          <p className="text-sm text-muted">Nie trzeba, posiłki wystarczą</p>
        ) : sameForAll ? (
          <>
            <p className="font-semibold leading-snug">
              {first.name} <span className="font-normal text-muted">{first.amount}</span>
            </p>
            <p className="mt-0.5 text-xs text-muted">
              <span className="font-semibold text-fg/80">{first.kcal} kcal</span> · {first.protein} g białka
            </p>
          </>
        ) : (
          <ul className="mt-0.5 space-y-0.5 text-sm">
            {portions.map((p) => {
              const s = p.snacks[index];
              return (
                <li key={p.memberId} className={cn(p.memberId === meId ? "font-semibold" : "text-muted")}>
                  {p.name}: {s ? `${s.name} ${s.amount}` : "bez przekąski"}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </li>
  );
}

function PortionSummary({ portions }: { portions: MemberDay[] }) {
  return (
    <div className="space-y-3 border-t border-border px-4 py-3.5">
      {portions.map((p) => {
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
          </div>
        );
      })}
    </div>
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

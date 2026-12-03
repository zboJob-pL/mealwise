"use client";
import { useEffect } from "react";
import Link from "next/link";
import { useLiveQuery } from "dexie-react-hooks";
import { CalendarDays, ChefHat, History, Loader2, Sparkles } from "lucide-react";
import { addDays, dateRange, diffDays, formatDayPL, todayPL } from "@/lib/dates";
import { ensureStoredSnacks, loadLocalPlanView } from "@/lib/local/plan";
import { usePhotoUrls } from "@/lib/local/photos";
import { portionsForDay } from "@/lib/plan-view";
import { MAX_PLAN_DAYS } from "@/lib/planner";
import { cn } from "@/lib/cn";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useSyncStatus } from "@/components/local-sync";
import { DayCard, cookingFor } from "./day-card";
import { PlanGenerator } from "./plan-generator";
import { PlanHouseholdProvider, type PlanHousehold } from "./plan-context";

const MIN_RECIPES = 5;
const PAST_DAYS = 7;

/** Plan z lokalnej bazy w telefonie: otwiera się od razu i działa bez zasięgu. */
export function PlanView({
  household: serverHousehold,
  memberId,
  showPast,
}: {
  household: PlanHousehold;
  memberId: string;
  showPast: boolean;
}) {
  const sync = useSyncStatus();
  const today = todayPL();
  const from = showPast ? addDays(today, -PAST_DAYS) : today;
  const to = showPast ? addDays(today, -1) : addDays(today, 30);
  const view = useLiveQuery(() => loadLocalPlanView(serverHousehold.id, from, to), [serverHousehold.id, from, to]);
  const photos = usePhotoUrls(view?.entries.map((e) => e.recipe?.photo_path) ?? []);
  // plan ułożony przed zapisywaniem przekąsek: jednorazowo dopisuje je do planu
  useEffect(() => {
    if (sync.ready) void ensureStoredSnacks(serverHousehold);
  }, [sync.ready, serverHousehold]);

  if (!view || (!sync.ready && view.entries.length === 0 && view.recipeCount === 0)) {
    return (
      <>
        <PageHeader title={showPast ? "Poprzednie dni" : "Plan"} />
        <div className="flex justify-center py-16 text-muted">
          <Loader2 className="size-6 animate-spin" />
        </div>
      </>
    );
  }

  const household = { ...serverHousehold, ...(view.household ?? {}) } as PlanHousehold;
  const { entries, members, items, recipeCount } = view;
  const member = { id: memberId };
  const cookDays = new Set(entries.flatMap((e) => (e.session ? [e.session.cook_date] : [])));
  const lastPlanned = entries.length > 0 ? entries[entries.length - 1].date : null;
  const days = showPast ? dateRange(from, PAST_DAYS) : lastPlanned ? dateRange(today, diffDays(lastPlanned, today) + 1) : [];
  const nextStart = lastPlanned && !showPast ? addDays(lastPlanned, 1) : today;
  const defaultStart = diffDays(nextStart, today) > 7 ? today : nextStart;
  const range =
    days.length > 0
      ? `${formatDayPL(days[0], { weekday: "short", day: "numeric", month: "short" })} – ${formatDayPL(days[days.length - 1], { weekday: "short", day: "numeric", month: "short" })}`
      : undefined;

  const generator = (
    <PlanGenerator
      today={today}
      defaultStart={defaultStart}
      plannedUntil={showPast ? null : lastPlanned}
      cookEveryDays={household.cook_every_days}
    />
  );

  return (
    <PlanHouseholdProvider value={household}>
    <>
      <PageHeader
        title={showPast ? "Poprzednie dni" : "Plan"}
        subtitle={range}
        back={showPast ? { href: "/plan", label: "Plan" } : undefined}
        action={
          !showPast && lastPlanned ? (
            <a href="#nowy-plan" className={buttonClass("primary", "sm")}>
              <Sparkles className="size-4" />
              Nowy plan
            </a>
          ) : undefined
        }
      />

      {showPast ? (
        entries.length === 0 ? (
          <EmptyState icon={History} title="Brak planu w ostatnich dniach" />
        ) : (
          <div className="space-y-4">
            {days.map((date) => (
              <DayCard
                key={date}
                date={date}
                entries={entries.filter((e) => e.date === date)}
                cooking={cookingFor(date, entries)}
                today={today}
                portions={portionsForDay(date, entries, members, items)}
                photos={photos}
                meId={member.id}
                items={items.filter((i) => i.date === date)}
              members={members}
              />
            ))}
          </div>
        )
      ) : days.length === 0 ? (
        recipeCount < MIN_RECIPES ? (
          <EmptyState
            icon={CalendarDays}
            title="Najpierw dodaj kilka przepisów"
            action={
              <Link href="/przepisy/nowy" className={buttonClass("primary")}>
                Dodaj przepis
              </Link>
            }
          >
            Do ułożenia planu potrzeba co najmniej {MIN_RECIPES} przepisów (masz {recipeCount}). Najlepiej kilka obiadów do
            pojemnika, kolacji i śniadań.
          </EmptyState>
        ) : (
          <Card className="p-4">
            <h2 className="mb-1 text-lg font-bold">Ułóż plan</h2>
            <p className="mb-4 text-sm text-muted">
              Wybierz dzień startu i na ile dni robisz zakupy. Obiady do pracy tylko z dań do pojemnika, bez powtórek z
              ostatnich dni.
            </p>
            {generator}
          </Card>
        )
      ) : (
        <div className="space-y-4">
          <nav
            aria-label="Dni planu"
            className="sticky top-0 z-10 -mx-4 bg-bg/90 px-4 py-2 backdrop-blur md:static md:mx-0 md:bg-transparent md:px-0"
          >
            <ol className="no-scrollbar flex gap-1.5 overflow-x-auto">
              {days.map((date) => {
                const isToday = date === today;
                return (
                  <li key={date} className="min-w-12 flex-1">
                    <a
                      href={`#dzien-${date}`}
                      className={cn(
                        "flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-semibold transition-colors",
                        isToday ? "bg-accent text-accent-fg shadow-accent" : "bg-surface text-fg shadow-soft",
                      )}
                    >
                      <span className={cn("uppercase", isToday ? "text-accent-fg/80" : "text-muted")}>
                        {formatDayPL(date, { weekday: "short" }).replace(".", "")}
                      </span>
                      <span className="text-base font-extrabold tabular-nums">{Number(date.slice(8))}</span>
                      {cookDays.has(date) ? (
                        <ChefHat
                          aria-label="dzień gotowania"
                          className={cn("size-3.5", isToday ? "text-accent-fg" : "text-cook")}
                        />
                      ) : (
                        <span className="size-3.5" />
                      )}
                    </a>
                  </li>
                );
              })}
            </ol>
            {cookDays.size > 0 ? (
              <p className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-muted">
                <ChefHat className="size-3.5 text-cook" /> dzień gotowania
              </p>
            ) : null}
          </nav>
          {days.map((date) => (
            <DayCard
              key={date}
              date={date}
              entries={entries.filter((e) => e.date === date)}
              cooking={cookingFor(date, entries)}
              today={today}
              editable
              portions={portionsForDay(date, entries, members, items)}
              photos={photos}
              meId={member.id}
              items={items.filter((i) => i.date === date)}
              members={members}
            />
          ))}
          <Card id="nowy-plan" className="scroll-mt-24 p-4">
            <h2 className="mb-1 text-lg font-bold">Nowy plan</h2>
            <p className="mb-4 text-sm text-muted">
              Np. w czwartek na 3, 5 albo 7 dni (do {MAX_PLAN_DAYS}). Zablokowane dni zostają bez zmian.
            </p>
            {generator}
          </Card>
          <Link href="/plan?wstecz=1" className="flex min-h-11 items-center justify-center gap-1.5 text-sm font-medium text-muted">
            <History className="size-4" />
            Poprzednie dni
          </Link>
        </div>
      )}
    </>
    </PlanHouseholdProvider>
  );
}

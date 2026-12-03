import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { addDays, dateRange, formatDayPL, mondayOf, todayPL } from "@/lib/dates";
import { loadMemberProfiles, loadSnackOptions, loadWeekPlan, portionsForDay } from "@/lib/plan-data";
import { requireHousehold } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { EmptyState } from "@/components/empty-state";
import { buttonClass } from "@/components/ui/button";
import { DayCard, cookingFor } from "@/components/plan/day-card";
import { GeneratePlanButton } from "@/components/plan/plan-controls";
import { signedPhotoUrls } from "@/lib/recipes";
import { cn } from "@/lib/cn";

export const metadata = { title: "Plan" };

const MIN_RECIPES = 5;

export default async function PlanPage({ searchParams }: { searchParams: Promise<{ tydzien?: string }> }) {
  const { tydzien } = await searchParams;
  const { supabase, household, member } = await requireHousehold();
  const today = todayPL();
  const monday = mondayOf(tydzien && /^\d{4}-\d{2}-\d{2}$/.test(tydzien) ? tydzien : today);
  const sunday = addDays(monday, 6);

  const [plan, { count }, members, snacks] = await Promise.all([
    loadWeekPlan(supabase, household.id, monday),
    supabase.from("recipes").select("id", { count: "exact", head: true }).eq("household_id", household.id),
    loadMemberProfiles(supabase, household.id),
    loadSnackOptions(supabase, household.id),
  ]);
  const recipeCount = count ?? 0;
  const entries = plan?.entries ?? [];
  const isPastWeek = sunday < today;
  const photos = await signedPhotoUrls(supabase, entries.map((e) => e.recipe?.photo_path ?? null));
  const cookDays = new Set(entries.flatMap((e) => (e.session ? [e.session.cook_date] : [])));
  const range = `${formatDayPL(monday, { day: "numeric", month: monday.slice(5, 7) === sunday.slice(5, 7) ? undefined : "long" })} – ${formatDayPL(sunday, { day: "numeric", month: "long" })}`;

  return (
    <>
      <PageHeader
        title="Plan"
        subtitle={range}
        action={
          <div className="flex items-center gap-1">
            <Link href={`/plan?tydzien=${addDays(monday, -7)}`} className={buttonClass("ghost", "icon")} aria-label="Poprzedni tydzień">
              <ChevronLeft className="size-5" />
            </Link>
            {monday !== mondayOf(today) ? (
              <Link href="/plan" className={buttonClass("secondary", "sm")}>
                Ten tydzień
              </Link>
            ) : null}
            <Link href={`/plan?tydzien=${addDays(monday, 7)}`} className={buttonClass("ghost", "icon")} aria-label="Następny tydzień">
              <ChevronRight className="size-5" />
            </Link>
          </div>
        }
      />

      {entries.length === 0 ? (
        isPastWeek ? (
          <EmptyState icon={CalendarDays} title="Brak planu na ten tydzień" />
        ) : recipeCount < MIN_RECIPES ? (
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
          <EmptyState
            icon={CalendarDays}
            title="Ułóż plan jednym przyciskiem"
            action={<GeneratePlanButton week={monday} label="Ułóż plan" />}
          >
            Gotowanie co {household.cook_every_days === 1 ? "dzień" : `${household.cook_every_days} dni`}, obiady do pracy
            tylko z dań do pojemnika, bez powtórek z ostatnich tygodni.
          </EmptyState>
        )
      ) : (
        <div className="space-y-4">
          <nav aria-label="Dni tygodnia" className="sticky top-0 z-10 -mx-4 bg-bg/90 px-4 py-2 backdrop-blur md:static md:mx-0 md:bg-transparent md:px-0">
            <ol className="grid grid-cols-7 gap-1.5">
              {dateRange(monday, 7).map((date) => {
                const isToday = date === today;
                return (
                  <li key={date}>
                    <a
                      href={`#dzien-${date}`}
                      className={cn(
                        "flex min-h-16 flex-col items-center justify-center gap-0.5 rounded-2xl text-xs font-semibold transition-colors",
                        isToday ? "bg-accent text-accent-fg shadow-accent" : "bg-surface text-fg shadow-soft",
                        date < today && !isToday && "opacity-50",
                      )}
                    >
                      <span className={cn("uppercase", isToday ? "text-accent-fg/80" : "text-muted")}>
                        {formatDayPL(date, { weekday: "short" }).replace(".", "")}
                      </span>
                      <span className="text-base font-extrabold tabular-nums">{Number(date.slice(8))}</span>
                      <span
                        aria-label={cookDays.has(date) ? "gotowanie" : undefined}
                        className={cn("size-1.5 rounded-full", cookDays.has(date) ? (isToday ? "bg-accent-fg" : "bg-accent") : "bg-transparent")}
                      />
                    </a>
                  </li>
                );
              })}
            </ol>
          </nav>
          {dateRange(monday, 7).map((date) => (
            <DayCard
              key={date}
              date={date}
              entries={entries.filter((e) => e.date === date)}
              cooking={cookingFor(date, entries)}
              today={today}
              planId={plan?.id}
              editable
              portions={portionsForDay(date, entries, members, snacks)}
              photos={photos}
              meId={member.id}
            />
          ))}
          {!isPastWeek ? (
            <div className="flex flex-col items-start gap-1 pt-2">
              <GeneratePlanButton week={monday} label="Ułóż od nowa" variant="secondary" />
              <p className="text-xs text-muted">Zablokowane dni i miniony czas zostają bez zmian.</p>
            </div>
          ) : null}
        </div>
      )}
    </>
  );
}

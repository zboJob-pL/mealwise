import Link from "next/link";
import { BookOpen, CalendarDays, Settings } from "lucide-react";
import { requireHousehold } from "@/lib/session";
import { PageHeader } from "@/components/page-header";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { DayCard, cookingFor } from "@/components/plan/day-card";
import { addDays, todayPL } from "@/lib/dates";
import { loadEntriesBetween, loadMemberProfiles, loadSnackOptions, portionsForDay } from "@/lib/plan-data";

export const metadata = { title: "Dziś" };

const RECIPES_FOR_GOOD_PLAN = 10;

export default async function TodayPage() {
  const { supabase, member, household } = await requireHousehold();
  const todayDate = todayPL();
  const tomorrow = addDays(todayDate, 1);
  const [{ count }, entries, members, snacks] = await Promise.all([
    supabase.from("recipes").select("id", { count: "exact", head: true }).eq("household_id", household.id),
    loadEntriesBetween(supabase, household.id, todayDate, addDays(todayDate, 3)),
    loadMemberProfiles(supabase, household.id),
    loadSnackOptions(supabase, household.id),
  ]);
  const recipeCount = count ?? 0;

  const today = new Intl.DateTimeFormat("pl-PL", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
  const progress = Math.min(100, Math.round((recipeCount / RECIPES_FOR_GOOD_PLAN) * 100));

  return (
    <>
      <PageHeader
        title={`Cześć, ${member.display_name}`}
        subtitle={<span className="capitalize">{today}</span>}
        action={
          <Link href="/ustawienia" className={buttonClass("ghost", "icon", "md:hidden")} aria-label="Ustawienia">
            <Settings className="size-5" />
          </Link>
        }
      />

      <div className="space-y-4">
        {entries.some((e) => e.date <= tomorrow) ? (
          [todayDate, tomorrow].map((date) => (
            <DayCard key={date} date={date} entries={entries.filter((e) => e.date === date)} cooking={cookingFor(date, entries)} today={todayDate} portions={portionsForDay(date, entries, members, snacks)} />
          ))
        ) : (
          <Link href="/plan" className={buttonClass("primary", "lg", "w-full")}>
            <CalendarDays className="size-5" />
            Ułóż plan na ten tydzień
          </Link>
        )}
        {recipeCount < RECIPES_FOR_GOOD_PLAN ? (
        <Card className="overflow-hidden">
          <div className="bg-gradient-to-br from-accent-soft to-transparent p-5">
            <div className="flex items-center gap-3">
              <div className="flex size-11 items-center justify-center rounded-xl bg-accent text-accent-fg">
                <CalendarDays className="size-6" />
              </div>
              <div>
                <p className="font-semibold">Tu zobaczysz plan na dziś i jutro</p>
                <p className="text-sm text-muted">Co jesz, ile nakłada każdy domownik i czy to dzień gotowania.</p>
              </div>
            </div>
          </div>
          <div className="space-y-3 p-5 pt-4">
            <div className="flex items-baseline justify-between text-sm">
              <span className="font-medium">Przepisy w bazie</span>
              <span className="text-muted">
                {recipeCount} z {RECIPES_FOR_GOOD_PLAN} na dobry start
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${progress}%` }} />
            </div>
            <p className="text-sm text-muted">
              Im więcej szybkich przepisów, tym bardziej urozmaicony będzie automatyczny plan.
            </p>
            <Link href="/przepisy/nowy" className={buttonClass("primary", "md", "w-full sm:w-auto")}>
              <BookOpen className="size-5" />
              Dodaj przepis
            </Link>
          </div>
        </Card>
        ) : null}
      </div>
    </>
  );
}

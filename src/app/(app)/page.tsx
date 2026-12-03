import Link from "next/link";
import { BookOpen, CalendarDays, ChefHat, Flame } from "lucide-react";
import { requireHousehold } from "@/lib/session";
import { buttonClass } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ProgressRing } from "@/components/ui/progress-ring";
import { DayCard, cookingFor } from "@/components/plan/day-card";
import { addDays, todayPL } from "@/lib/dates";
import { signedPhotoUrls } from "@/lib/recipes";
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
  const photos = await signedPhotoUrls(
    supabase,
    entries.map((e) => e.recipe?.photo_path ?? null),
  );

  const todayLabel = new Intl.DateTimeFormat("pl-PL", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
  const progress = Math.min(100, Math.round((recipeCount / RECIPES_FOR_GOOD_PLAN) * 100));
  const hasPlan = entries.some((e) => e.date <= tomorrow);
  const todayPortions = portionsForDay(todayDate, entries, members, snacks, household.snacks_per_day);
  const mine = todayPortions.find((p) => p.memberId === member.id);
  const cookingToday = cookingFor(todayDate, entries);

  return (
    <>
      <header className="mb-5 flex items-center justify-between gap-3 pt-2">
        <div className="min-w-0">
          <p className="text-sm font-medium text-muted first-letter:uppercase">{todayLabel}</p>
          <h1 className="truncate text-2xl font-extrabold tracking-tight">Cześć, {member.display_name} 👋</h1>
        </div>
        <Link
          href="/ustawienia"
          aria-label="Ustawienia"
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-base font-bold text-accent-strong md:hidden"
        >
          {member.display_name.slice(0, 1).toUpperCase()}
        </Link>
      </header>

      <div className="space-y-4">
        {mine && mine.targets ? (
          <div className="flex items-center gap-5 rounded-3xl bg-gradient-to-br from-accent to-accent-strong p-5 text-white shadow-accent">
            <ProgressRing value={mine.total.kcal} max={mine.targets.kcal}>
              <div className="text-center leading-tight">
                <p className="text-xl font-extrabold tabular-nums">{Math.round(mine.total.kcal)}</p>
                <p className="text-[11px] font-medium text-white/80">z {Math.round(mine.targets.kcal)} kcal</p>
              </div>
            </ProgressRing>
            <div className="min-w-0 flex-1 space-y-3">
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                <Flame className="size-4" />
                Twój plan na dziś
              </p>
              <MacroBar label="Białko" value={mine.total.protein} max={mine.targets.protein} className="bg-white" />
              {cookingToday.length > 0 ? (
                <p className="flex w-fit items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-sm font-semibold">
                  <ChefHat className="size-4" />
                  Dziś gotujesz
                </p>
              ) : (
                <p className="text-sm text-white/80">Dziś bez gotowania</p>
              )}
            </div>
          </div>
        ) : null}

        {hasPlan ? (
          [todayDate, tomorrow].map((date) => (
            <DayCard
              key={date}
              date={date}
              entries={entries.filter((e) => e.date === date)}
              cooking={cookingFor(date, entries)}
              today={todayDate}
              portions={portionsForDay(date, entries, members, snacks, household.snacks_per_day)}
              photos={photos}
              meId={member.id}
              snackSlots={household.snacks_per_day}
            />
          ))
        ) : (
          <Card className="overflow-hidden">
            <div className="flex items-center gap-4 bg-gradient-to-br from-accent-soft to-transparent p-5">
              <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-accent text-accent-fg shadow-accent">
                <CalendarDays className="size-7" />
              </div>
              <div>
                <p className="text-lg font-bold">Brak planu na dziś</p>
                <p className="text-sm text-muted">Wybierz, od kiedy i na ile dni, a aplikacja ułoży resztę.</p>
              </div>
            </div>
            <div className="p-5 pt-2">
              <Link href="/plan" className={buttonClass("primary", "lg", "w-full")}>
                Ułóż plan
              </Link>
            </div>
          </Card>
        )}

        {recipeCount < RECIPES_FOR_GOOD_PLAN ? (
          <Card className="space-y-3 p-5">
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-bold">Przepisy w bazie</p>
              <span className="text-sm font-semibold text-accent-strong tabular-nums">
                {recipeCount} / {RECIPES_FOR_GOOD_PLAN}
              </span>
            </div>
            <div className="h-2.5 overflow-hidden rounded-full bg-surface-2">
              <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${progress}%` }} />
            </div>
            <p className="text-sm text-muted">Im więcej szybkich przepisów, tym bardziej urozmaicony plan.</p>
            <Link href="/przepisy/nowy" className={buttonClass("secondary", "md", "w-full")}>
              <BookOpen className="size-5" />
              Dodaj przepis
            </Link>
          </Card>
        ) : null}
      </div>
    </>
  );
}

function MacroBar({ label, value, max, className }: { label: string; value: number; max: number; className: string }) {
  const pct = max > 0 ? Math.min(100, (value / max) * 100) : 0;
  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between text-xs">
        <span className="font-semibold">{label}</span>
        <span className="tabular-nums text-white/80">
          {Math.round(value)} / {Math.round(max)} g
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-white/25">
        <div className={`h-full rounded-full ${className}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

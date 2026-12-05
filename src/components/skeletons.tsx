import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { PageHeader } from "@/components/page-header";

/**
 * Szkielety ekranów: szare zarysy kart w miejscu danych, zanim lokalna baza je odda.
 * Mają te same wymiary co prawdziwe karty, więc po wczytaniu nic nie skacze.
 */
function Bone({ className }: { className?: string }) {
  return <div className={cn("rounded-full bg-surface-2", className)} />;
}

function Skeleton({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div aria-busy="true" aria-label="Wczytywanie" className={cn("motion-safe:animate-pulse", className)}>
      {children}
    </div>
  );
}

function MealRowBones() {
  return (
    <div className="flex items-center gap-3">
      <div className="size-16 shrink-0 rounded-2xl bg-surface-2" />
      <div className="flex-1 space-y-2">
        <Bone className="h-3 w-16" />
        <Bone className="h-4 w-3/4" />
      </div>
    </div>
  );
}

function DayCardBones() {
  return (
    <div className="rounded-3xl bg-surface p-4 shadow-soft">
      <div className="mb-4 flex items-center gap-2">
        <Bone className="h-5 w-24" />
        <Bone className="h-4 w-20" />
      </div>
      <div className="space-y-3">
        <MealRowBones />
        <MealRowBones />
        <MealRowBones />
      </div>
    </div>
  );
}

export function TodaySkeleton() {
  return (
    <Skeleton className="space-y-4 pt-2">
      <div className="mb-5 flex items-center justify-between gap-3">
        <div className="space-y-2">
          <Bone className="h-4 w-32" />
          <Bone className="h-7 w-48" />
        </div>
        <div className="size-11 rounded-full bg-surface-2 md:hidden" />
      </div>
      <div className="flex items-center gap-5 rounded-3xl bg-accent-soft p-5">
        <div className="size-28 shrink-0 rounded-full border-[10px] border-surface/70" />
        <div className="flex-1 space-y-3">
          <Bone className="h-4 w-32 bg-surface/70" />
          <Bone className="h-2 w-full bg-surface/70" />
          <Bone className="h-6 w-28 bg-surface/70" />
        </div>
      </div>
      <DayCardBones />
      <DayCardBones />
    </Skeleton>
  );
}

export function PlanSkeleton({ title = "Plan" }: { title?: string }) {
  return (
    <>
      <PageHeader title={title} />
      <Skeleton className="space-y-4">
        <div className="flex gap-1.5 overflow-hidden py-2">
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="h-14 min-w-12 flex-1 rounded-2xl bg-surface-2" />
          ))}
        </div>
        <DayCardBones />
        <DayCardBones />
      </Skeleton>
    </>
  );
}

export function ShoppingListSkeleton() {
  return (
    <>
      <PageHeader title="Lista zakupów" />
      <Skeleton className="space-y-4">
        <div className="h-12 rounded-2xl bg-surface-2" />
        <div className="flex gap-2">
          <div className="h-12 flex-1 rounded-2xl bg-surface-2" />
          <div className="size-12 rounded-2xl bg-surface-2" />
        </div>
        <div className="space-y-3 rounded-3xl bg-surface p-4 shadow-soft">
          <div className="flex justify-between">
            <Bone className="h-4 w-32" />
            <Bone className="h-4 w-10" />
          </div>
          <Bone className="h-2.5 w-full" />
        </div>
        {[4, 3, 2].map((rows, s) => (
          <div key={s} className="rounded-3xl bg-surface p-4 shadow-soft">
            <div className="mb-3 flex items-center gap-3">
              <div className="size-9 rounded-full bg-surface-2" />
              <Bone className="h-4 w-28" />
            </div>
            <div className="space-y-3">
              {Array.from({ length: rows }, (_, i) => (
                <div key={i} className="flex items-center gap-3">
                  <div className="size-6 rounded-full bg-surface-2" />
                  <Bone className={cn("h-4", i % 2 ? "w-1/2" : "w-2/3")} />
                </div>
              ))}
            </div>
          </div>
        ))}
      </Skeleton>
    </>
  );
}

export function RecipesSkeleton() {
  return (
    <>
      <PageHeader title="Przepisy" />
      <Skeleton>
        <div className="space-y-3">
          <div className="h-12 rounded-2xl bg-surface-2" />
          <div className="-mx-4 flex gap-2 overflow-hidden px-4 py-1 md:mx-0 md:px-0">
            {[24, 28, 24, 28, 24].map((w, i) => (
              <div key={i} className="h-9 shrink-0 rounded-full bg-surface-2" style={{ width: `${w * 4}px` }} />
            ))}
          </div>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="overflow-hidden rounded-3xl bg-surface shadow-soft">
              <div className="p-2 pb-0">
                <div className="aspect-[4/3] w-full rounded-[1.25rem] bg-surface-2" />
              </div>
              <div className="space-y-2 p-3 pt-2.5">
                <Bone className="h-4 w-5/6" />
                <Bone className="h-4 w-1/2" />
                <div className="flex gap-1.5 pt-1">
                  <Bone className="h-4 w-14" />
                  <Bone className="h-4 w-10" />
                </div>
              </div>
            </div>
          ))}
        </div>
      </Skeleton>
    </>
  );
}

export function RecipeDetailSkeleton() {
  return (
    <>
      <PageHeader title="Przepis" back={{ href: "/przepisy", label: "Przepisy" }} />
      <Skeleton className="grid gap-4 md:grid-cols-2 md:items-start">
        <div className="space-y-4">
          <div className="aspect-[16/10] w-full rounded-3xl bg-surface-2" />
          <div className="flex gap-1.5">
            <Bone className="h-6 w-16" />
            <Bone className="h-6 w-20" />
            <Bone className="h-6 w-24" />
          </div>
        </div>
        <div className="space-y-3 rounded-3xl bg-surface p-4 shadow-soft">
          <Bone className="h-5 w-28" />
          {Array.from({ length: 5 }, (_, i) => (
            <div key={i} className="flex justify-between gap-3">
              <Bone className={cn("h-4", i % 2 ? "w-1/2" : "w-2/3")} />
              <Bone className="h-4 w-12" />
            </div>
          ))}
        </div>
      </Skeleton>
    </>
  );
}

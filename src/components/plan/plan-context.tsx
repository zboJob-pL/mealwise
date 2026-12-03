"use client";
import { createContext, useContext } from "react";
import type { Household } from "@/lib/types";

export type PlanHousehold = Pick<Household, "id" | "cook_every_days" | "max_prep_minutes" | "snacks_per_day">;

const Ctx = createContext<PlanHousehold | null>(null);

/** Gospodarstwo dla przycisków planu (zamiana dania, blokada dnia, układanie). */
export const PlanHouseholdProvider = Ctx.Provider;

export function usePlanHousehold() {
  const h = useContext(Ctx);
  if (!h) throw new Error("Brak PlanHouseholdProvider");
  return h;
}

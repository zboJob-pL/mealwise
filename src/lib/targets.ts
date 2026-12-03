import type { Macros } from "./nutrition";

export type NutritionProfile = {
  sex: "k" | "m" | null;
  birth_year: number | null;
  height_cm: number | null;
  weight_kg: number | null;
  activity: number;
  training_from: string | null;
  training_to: string | null;
  kcal_override: number | null;
  protein_override: number | null;
  fat_override: number | null;
  carbs_override: number | null;
};

export const ACTIVITY_LEVELS = [
  { value: 1.2, label: "Siedzący tryb, mało ruchu" },
  { value: 1.4, label: "Lekka aktywność (spacery, 1–2 treningi)" },
  { value: 1.6, label: "Umiarkowana (3–4 treningi w tygodniu)" },
  { value: 1.8, label: "Wysoka (codzienne treningi, praca fizyczna)" },
];

export const PROTEIN_PER_KG = { normal: 1.2, training: 1.8 };
const TRAINING_KCAL_BONUS = 1.05;
const FAT_SHARE = 0.3;

export function isTraining(p: Pick<NutritionProfile, "training_from" | "training_to">, date: string) {
  if (!p.training_from) return false;
  return date >= p.training_from && (!p.training_to || date <= p.training_to);
}

/** Cele dzienne z wzoru Mifflina-St Jeora. null, gdy brakuje danych profilu. */
export function computeTargets(p: NutritionProfile, date: string, currentYear = Number(date.slice(0, 4))): Macros | null {
  if (!p.sex || !p.birth_year || !p.height_cm || !p.weight_kg) return null;
  const age = currentYear - p.birth_year;
  const w = Number(p.weight_kg);
  const bmr = 10 * w + 6.25 * p.height_cm - 5 * age + (p.sex === "m" ? 5 : -161);
  const training = isTraining(p, date);
  const kcal = Math.round((bmr * Number(p.activity) * (training ? TRAINING_KCAL_BONUS : 1)) / 10) * 10;
  const protein = Math.round(w * (training ? PROTEIN_PER_KG.training : PROTEIN_PER_KG.normal));
  const fat = Math.round((kcal * FAT_SHARE) / 9);
  const carbs = Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, fat, carbs };
}

/** Cele po uwzględnieniu ręcznych nadpisań. Same nadpisania wystarczą, gdy profil jest niepełny. */
export function effectiveTargets(p: NutritionProfile, date: string): Macros | null {
  const auto = computeTargets(p, date);
  const kcal = p.kcal_override ?? auto?.kcal;
  if (!kcal) return null;
  const training = isTraining(p, date);
  const protein =
    p.protein_override ?? auto?.protein ?? (p.weight_kg ? Math.round(Number(p.weight_kg) * (training ? 1.8 : 1.2)) : Math.round((kcal * 0.2) / 4));
  const fat = p.fat_override ?? Math.round((kcal * FAT_SHARE) / 9);
  const carbs = p.carbs_override ?? Math.max(0, Math.round((kcal - protein * 4 - fat * 9) / 4));
  return { kcal, protein, fat, carbs };
}

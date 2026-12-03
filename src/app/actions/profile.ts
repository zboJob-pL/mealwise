"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireHousehold } from "@/lib/session";

const optInt = (min: number, max: number) =>
  z.preprocess((v) => (v === "" || v == null ? null : Number(String(v).replace(",", "."))), z.number().int().min(min).max(max).nullable());
const optNum = (min: number, max: number) =>
  z.preprocess((v) => (v === "" || v == null ? null : Number(String(v).replace(",", "."))), z.number().min(min).max(max).nullable());
const optDate = z.preprocess((v) => (v ? v : null), z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable());

const schema = z.object({
  id: z.uuid(),
  sex: z.preprocess((v) => (v ? v : null), z.enum(["k", "m"]).nullable()),
  birth_year: optInt(1900, 2100),
  height_cm: optInt(50, 250),
  weight_kg: optNum(10, 400),
  activity: z.coerce.number().min(1.1).max(2.2),
  default_servings: z.preprocess((v) => Number(String(v ?? "1").replace(",", ".")), z.number().min(0.5).max(4).multipleOf(0.5)),
  training_from: optDate,
  training_to: optDate,
  kcal_override: optInt(800, 6000),
  protein_override: optInt(10, 400),
  fat_override: optInt(10, 300),
  carbs_override: optInt(10, 900),
});

export type ProfileState = { error?: string; ok?: boolean } | undefined;

export async function updateNutritionProfile(_: ProfileState, formData: FormData): Promise<ProfileState> {
  const { supabase } = await requireHousehold();
  const raw = Object.fromEntries(formData.entries());
  if (raw.training !== "on") {
    raw.training_from = "";
    raw.training_to = "";
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const field = parsed.error.issues[0].path[0];
    return { error: `Sprawdź pole: ${LABELS[String(field)] ?? String(field)}` };
  }
  const { id, ...data } = parsed.data;
  if (data.training_from && data.training_to && data.training_to < data.training_from) {
    return { error: "Koniec treningów nie może być przed początkiem." };
  }
  const { error } = await supabase.from("household_members").update(data).eq("id", id);
  if (error) return { error: "Nie udało się zapisać profilu." };
  revalidatePath("/", "layout");
  return { ok: true };
}

const LABELS: Record<string, string> = {
  birth_year: "rok urodzenia",
  height_cm: "wzrost",
  weight_kg: "waga",
  kcal_override: "kcal",
  protein_override: "białko",
  fat_override: "tłuszcz",
  carbs_override: "węglowodany",
  training_from: "początek treningów",
  training_to: "koniec treningów",
  default_servings: "porcje",
};

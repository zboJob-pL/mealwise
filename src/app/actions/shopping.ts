"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireHousehold } from "@/lib/session";
import { packageQuantity } from "@/lib/shopping";
import { toGrams } from "@/lib/units";

async function activeList() {
  const ctx = await requireHousehold();
  const { supabase, household } = ctx;
  let { data: list } = await supabase
    .from("shopping_lists")
    .select("id")
    .eq("household_id", household.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!list) {
    const ins = await supabase.from("shopping_lists").insert({ household_id: household.id }).select("id").single();
    list = ins.data;
  }
  if (!list) throw new Error("Nie udało się utworzyć listy");
  return { ...ctx, listId: list.id as string };
}

const idSchema = z.uuid();

async function savePref(ingredientId: string, values: { pantry?: boolean; package_g?: number | null; package_label?: string | null }) {
  const { supabase, household, listId } = await activeList();
  const id = idSchema.parse(ingredientId);
  const { data: current } = await supabase
    .from("household_ingredient_prefs")
    .select("package_g, package_label, pantry")
    .eq("household_id", household.id)
    .eq("ingredient_id", id)
    .maybeSingle();
  const { error } = await supabase.from("household_ingredient_prefs").upsert({
    household_id: household.id,
    ingredient_id: id,
    package_g: current?.package_g ?? null,
    package_label: current?.package_label ?? null,
    pantry: current?.pantry ?? null,
    ...values,
    updated_at: new Date().toISOString(),
  });
  return { supabase, listId, id, error };
}

/** „Zawsze mam w domu”: produkt trafia do sekcji „Sprawdź w domu” teraz i przy kolejnych listach. */
export async function setIngredientPantry(ingredientId: string, pantry: boolean): Promise<{ error?: string }> {
  const { supabase, listId, id, error } = await savePref(ingredientId, { pantry });
  if (error) return { error: "Nie udało się zapisać." };
  await supabase.from("shopping_items").update({ pantry, have: false }).eq("list_id", listId).eq("ingredient_id", id);
  revalidatePath("/lista");
  return {};
}

const packageSchema = z.object({
  amount: z.number().positive().max(100000),
  unit: z.enum(["g", "kg", "ml", "l", "szt."]),
});

/** Rozmiar opakowania w sklepie dla produktu (np. 1 l, 700 g, 10 szt.). Przelicza ilości na bieżącej liście. */
export async function setIngredientPackage(
  ingredientId: string,
  pkg: { amount: number; unit: string } | null,
): Promise<{ error?: string }> {
  let package_g: number | null = null;
  let package_label: string | null = null;
  if (pkg) {
    const parsed = packageSchema.safeParse(pkg);
    if (!parsed.success) return { error: "Podaj rozmiar opakowania, np. 700 g albo 1 l." };
    const { amount, unit } = parsed.data;
    const { supabase } = await activeList();
    const { data: conv } = await supabase
      .from("unit_conversions")
      .select("unit, grams")
      .eq("ingredient_id", idSchema.parse(ingredientId));
    const conversions = Object.fromEntries((conv ?? []).map((c) => [c.unit, Number(c.grams)]));
    package_g = toGrams(amount, unit, conversions);
    if (!package_g) return { error: "Dla tego produktu nie znam wagi 1 sztuki. Podaj opakowanie w g albo ml." };
    package_label = `${amount.toLocaleString("pl-PL", { maximumFractionDigits: 2 })} ${unit}`;
  }
  const { supabase, listId, id, error } = await savePref(ingredientId, { package_g, package_label });
  if (error) return { error: "Nie udało się zapisać." };

  const { data: items } = await supabase
    .from("shopping_items")
    .select("id, need_g, need, quantity")
    .eq("list_id", listId)
    .eq("ingredient_id", id);
  for (const item of items ?? []) {
    const needG = Number(item.need_g ?? 0);
    const exact = item.need ?? item.quantity;
    const quantity = package_g ? packageQuantity(needG, { package_g, package_label }) : null;
    await supabase
      .from("shopping_items")
      .update({ quantity: quantity ?? exact, need: quantity ? exact : null })
      .eq("id", item.id);
  }
  revalidatePath("/lista");
  return {};
}

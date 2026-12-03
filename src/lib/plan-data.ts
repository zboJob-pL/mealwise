import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { MemberProfileRow } from "@/lib/plan-view";

export type { MemberProfileRow } from "@/lib/plan-view";

export async function loadMemberProfiles(supabase: SupabaseClient, householdId: string) {
  const { data } = await supabase
    .from("household_members")
    .select(
      "id, display_name, default_servings, sex, birth_year, height_cm, weight_kg, activity, training_from, training_to, kcal_override, protein_override, fat_override, carbs_override",
    )
    .eq("household_id", householdId)
    .order("created_at");
  return (data ?? []) as MemberProfileRow[];
}

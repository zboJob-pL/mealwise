export const MEAL_TYPES = [
  { id: "sniadanie", label: "Śniadanie" },
  { id: "obiad", label: "Obiad" },
  { id: "kolacja", label: "Kolacja" },
  { id: "przekaska", label: "Przekąska" },
] as const;

export type MealTypeId = (typeof MEAL_TYPES)[number]["id"];

export function mealTypeLabel(id: string) {
  return MEAL_TYPES.find((m) => m.id === id)?.label ?? id;
}

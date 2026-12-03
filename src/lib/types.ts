export type Household = {
  id: string;
  name: string;
  cook_every_days: number;
  max_prep_minutes: number;
  /** ile przekąsek dziennie planer może dobrać każdej osobie (0–3) */
  snacks_per_day: number;
  department_order: string[];
};

export type Member = {
  id: string;
  household_id: string;
  user_id: string | null;
  display_name: string;
  role: "owner" | "member";
};

export type Ingredient = {
  id: string;
  household_id: string | null;
  name: string;
  department: string;
  default_unit: string;
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  nutrition_source: "katalog" | "recznie" | "ai";
  unit_conversions?: { unit: string; grams: number }[];
};

export type Recipe = {
  id: string;
  household_id: string;
  name: string;
  servings: number;
  prep_minutes: number;
  steps: string[];
  notes: string | null;
  photo_path: string | null;
  tags: string[];
  source_url: string | null;
  fits_container: boolean;
  shelf_life_days: number;
  meal_types: string[];
  kcal_per_serving: number;
  protein_per_serving: number;
  fat_per_serving: number;
  carbs_per_serving: number;
  created_at: string;
  updated_at: string;
};

export type RecipeIngredientRow = {
  id: string;
  amount: number;
  unit: string;
  note: string | null;
  position: number;
  /** dodatek do podania, np. twaróg do naleśników */
  serve_with?: boolean;
  ingredient: Ingredient;
};

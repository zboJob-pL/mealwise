"use client";
import { useMemo, useRef, useState, useTransition } from "react";
import { Camera, GripVertical, Loader2, Microwave, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { saveRecipeLocal } from "@/lib/local/recipes";
import type { RecipeInput } from "@/lib/recipe-schema";
import { createClient } from "@/lib/supabase/client";
import { computeRecipeNutrition } from "@/lib/nutrition";
import { resizeImage } from "@/lib/image";
import { MEAL_TYPES } from "@/lib/meal-types";
import { parseDecimal } from "@/lib/parse";
import { toGrams, UNITS } from "@/lib/units";
import { cn } from "@/lib/cn";
import type { Ingredient, Recipe, RecipeIngredientRow } from "@/lib/types";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { IngredientPicker } from "./ingredient-picker";
import { MacroSummary } from "./macro-summary";

const TAG_SUGGESTIONS = ["wysokobiałkowe", "wege", "ostre", "zupa", "sałatka", "makaron", "ryż", "kasza", "ryba", "kurczak"];

type Row = { key: string; ingredient: Ingredient; amount: string; unit: string; note: string; side: boolean };

function conversionsOf(ing: Ingredient) {
  return Object.fromEntries((ing.unit_conversions ?? []).map((c) => [c.unit, Number(c.grams)]));
}

export function RecipeForm({
  householdId,
  recipe,
  ingredients = [],
  photoUrl,
}: {
  householdId: string;
  recipe?: Partial<Recipe>;
  ingredients?: RecipeIngredientRow[];
  photoUrl?: string | null;
}) {
  const [name, setName] = useState(recipe?.name ?? "");
  const [servings, setServings] = useState(String(recipe?.servings ?? 4));
  const [prep, setPrep] = useState(recipe?.prep_minutes ? String(recipe.prep_minutes) : "");
  const [steps, setSteps] = useState((recipe?.steps ?? []).join("\n"));
  const [notes, setNotes] = useState(recipe?.notes ?? "");
  const [tags, setTags] = useState<string[]>(recipe?.tags ?? []);
  const [tagDraft, setTagDraft] = useState("");
  const [sourceUrl, setSourceUrl] = useState(recipe?.source_url ?? "");
  const [fitsContainer, setFitsContainer] = useState(recipe?.fits_container ?? true);
  const [shelfLife, setShelfLife] = useState(recipe?.shelf_life_days ?? 3);
  const [mealTypes, setMealTypes] = useState<string[]>(recipe?.meal_types ?? ["obiad", "kolacja"]);
  const [photoPath, setPhotoPath] = useState<string | null>(recipe?.photo_path ?? null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(photoUrl ?? null);
  const [uploading, setUploading] = useState(false);
  const [rows, setRows] = useState<Row[]>(() =>
    ingredients.map((ri) => ({
      key: ri.id,
      ingredient: ri.ingredient,
      amount: String(ri.amount).replace(".", ","),
      unit: ri.unit,
      note: ri.note ?? "",
      side: Boolean(ri.serve_with),
    })),
  );
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  // id nadawane w telefonie: przepis zapisuje się także bez internetu
  const [recipeId] = useState(() => recipe?.id ?? crypto.randomUUID());
  const fileRef = useRef<HTMLInputElement>(null);

  const servingsNum = Math.max(1, Math.round(parseDecimal(servings)) || 1);

  const nutrition = useMemo(
    () =>
      computeRecipeNutrition(
        rows.map((r) => ({
          amount: parseDecimal(r.amount),
          unit: r.unit,
          side: r.side,
          ingredient: {
            name: r.ingredient.name,
            kcal: Number(r.ingredient.kcal),
            protein: Number(r.ingredient.protein),
            fat: Number(r.ingredient.fat),
            carbs: Number(r.ingredient.carbs),
            conversions: conversionsOf(r.ingredient),
          },
        })),
        servingsNum,
      ),
    [rows, servingsNum],
  );

  function addIngredient(ing: Ingredient) {
    setRows((rs) => [
      ...rs,
      { key: crypto.randomUUID(), ingredient: ing, amount: "", unit: ing.default_unit || "g", note: "", side: false },
    ]);
    // fokus na ilości nowo dodanego składnika
    requestAnimationFrame(() => {
      const inputs = document.querySelectorAll<HTMLInputElement>("[data-amount-input]");
      inputs[inputs.length - 1]?.focus();
    });
  }

  function updateRow(key: string, patch: Partial<Row>) {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  }

  function toggleTag(tag: string) {
    setTags((t) => (t.includes(tag) ? t.filter((x) => x !== tag) : [...t, tag]));
  }

  function addTagDraft() {
    const t = tagDraft.trim().toLowerCase();
    if (t && !tags.includes(t)) setTags([...tags, t]);
    setTagDraft("");
  }

  async function onPhoto(file: File | undefined) {
    if (!file) return;
    if (!navigator.onLine) {
      setError("Zdjęcie dodasz, gdy będzie internet. Przepis możesz zapisać bez niego.");
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const blob = await resizeImage(file);
      const path = `${householdId}/${crypto.randomUUID()}.jpg`;
      const { error } = await createClient()
        .storage.from("recipe-photos")
        .upload(path, blob, { contentType: "image/jpeg", upsert: false });
      if (error) throw error;
      setPhotoPath(path);
      setPhotoPreview(URL.createObjectURL(blob));
    } catch {
      setError("Nie udało się wgrać zdjęcia.");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const payload: RecipeInput = {
      id: recipeId,
      name,
      servings: servingsNum,
      prep_minutes: Math.round(parseDecimal(prep)),
      steps: steps
        .split("\n")
        .map((s) => s.replace(/^\s*\d+[.)]\s*/, "").trim())
        .filter(Boolean),
      notes,
      photo_path: photoPath,
      tags,
      source_url: sourceUrl.trim(),
      fits_container: fitsContainer,
      shelf_life_days: shelfLife,
      meal_types: mealTypes as RecipeInput["meal_types"],
      ingredients: rows.map((r) => ({
        id: r.key,
        ingredient_id: r.ingredient.id,
        amount: parseDecimal(r.amount),
        unit: r.unit,
        note: r.note,
        serve_with: r.side,
      })),
    };
    start(async () => {
      const res = await saveRecipeLocal(householdId, payload);
      if (res.error) setError(res.error);
      // bez internetu lista przepisów (zapisana w telefonie) zamiast strony, której telefon jeszcze nie ma
      else router.push(navigator.onLine ? `/przepisy/${res.id}` : "/przepisy");
    });
  }

  return (
    <form onSubmit={submit} className="space-y-4 pb-24 md:pb-4">
      <div className="grid gap-4 md:grid-cols-2 md:items-start">
        <div className="space-y-4">
          <Card className="overflow-hidden">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="relative flex aspect-[16/10] w-full items-center justify-center bg-surface-2 text-muted"
            >
              {photoPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photoPreview} alt="" className="absolute inset-0 size-full object-cover" />
              ) : (
                <span className="flex flex-col items-center gap-2 text-sm font-medium">
                  <Camera className="size-7" />
                  Dodaj zdjęcie
                </span>
              )}
              {uploading ? (
                <span className="absolute inset-0 flex items-center justify-center bg-black/40 text-white">
                  <Loader2 className="size-6 animate-spin" />
                </span>
              ) : null}
            </button>
            {photoPreview ? (
              <div className="flex justify-end px-3 py-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setPhotoPath(null);
                    setPhotoPreview(null);
                  }}
                >
                  <X className="size-4" /> Usuń zdjęcie
                </Button>
              </div>
            ) : null}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => onPhoto(e.target.files?.[0])}
            />
          </Card>

          <Card className="space-y-4 p-4">
            <Field label="Nazwa przepisu">
              <Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={120} placeholder="np. Kurczak curry z ryżem" />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Porcje">
                <Input inputMode="numeric" value={servings} onChange={(e) => setServings(e.target.value)} required />
              </Field>
              <Field label="Czas pracy (min)">
                <Input inputMode="numeric" value={prep} onChange={(e) => setPrep(e.target.value)} required placeholder="np. 25" />
              </Field>
            </div>

            <div className="space-y-1.5">
              <span className="text-sm font-medium text-muted">Na jaki posiłek</span>
              <div className="flex flex-wrap gap-2">
                {MEAL_TYPES.map((m) => {
                  const on = mealTypes.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() =>
                        setMealTypes((t) => (on ? t.filter((x) => x !== m.id) : [...t, m.id]))
                      }
                      className={cn(
                        "rounded-full border px-3.5 py-1.5 text-sm font-medium transition",
                        on ? "border-accent bg-accent text-accent-fg" : "border-border text-muted",
                      )}
                      aria-pressed={on}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="flex items-center justify-between gap-3 rounded-2xl bg-surface-2 px-3.5 py-3">
              <span className="flex items-center gap-3">
                <Microwave className="size-5 text-accent" />
                <span>
                  <span className="block font-medium">Do pojemnika i mikrofalówki</span>
                  <span className="block text-xs text-muted">Można zabrać do pracy i podgrzać</span>
                </span>
              </span>
              <input
                type="checkbox"
                checked={fitsContainer}
                onChange={(e) => setFitsContainer(e.target.checked)}
                className="size-5 accent-[var(--accent)]"
              />
            </label>

            <div className="space-y-1.5">
              <span className="text-sm font-medium text-muted">Ile dni wytrzyma w lodówce</span>
              <div className="grid grid-cols-3 gap-2">
                {[1, 2, 3].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setShelfLife(d)}
                    className={cn(
                      "h-10 rounded-2xl border text-sm font-medium transition",
                      shelfLife === d ? "border-accent bg-accent-soft text-accent-strong" : "border-border text-muted",
                    )}
                    aria-pressed={shelfLife === d}
                  >
                    {d} {d === 1 ? "dzień" : "dni"}
                  </button>
                ))}
              </div>
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="space-y-3 p-4">
            <div className="flex items-baseline justify-between">
              <h2 className="font-semibold">Składniki</h2>
              <span className="text-xs text-muted">na {servingsNum} porcji</span>
            </div>
            {rows.length > 0 ? (
              <ul className="space-y-2">
                {rows.map((r) => {
                  const amount = parseDecimal(r.amount);
                  const unconvertible = amount > 0 && toGrams(amount, r.unit, conversionsOf(r.ingredient)) === null;
                  return (
                    <li key={r.key} className="rounded-2xl border border-border p-2.5">
                      <div className="flex items-center gap-2">
                        <GripVertical className="size-4 shrink-0 text-muted/50" />
                        <span className="min-w-0 flex-1 truncate font-medium">{r.ingredient.name}</span>
                        <button
                          type="button"
                          onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                          className="rounded-lg p-1.5 text-muted hover:bg-surface-2"
                          aria-label={`Usuń ${r.ingredient.name}`}
                        >
                          <Trash2 className="size-4" />
                        </button>
                      </div>
                      <div className="mt-2 grid grid-cols-[1fr_1fr_1.4fr] gap-2">
                        <Input
                          data-amount-input
                          inputMode="decimal"
                          value={r.amount}
                          onChange={(e) => updateRow(r.key, { amount: e.target.value })}
                          placeholder="ilość"
                          aria-label={`Ilość: ${r.ingredient.name}`}
                          className="h-10 px-2.5"
                        />
                        <Select
                          value={r.unit}
                          onChange={(e) => updateRow(r.key, { unit: e.target.value })}
                          className="h-10 px-2.5"
                          aria-label="Jednostka"
                        >
                          {[...new Set([r.unit, ...UNITS])].map((u) => (
                            <option key={u} value={u}>
                              {u}
                            </option>
                          ))}
                        </Select>
                        <Input
                          value={r.note}
                          onChange={(e) => updateRow(r.key, { note: e.target.value })}
                          placeholder="uwaga, np. pokrojona"
                          className="h-10 px-2.5 text-sm"
                          maxLength={200}
                          aria-label="Uwaga"
                        />
                      </div>
                      <label className="mt-2 flex items-center gap-2 text-xs text-muted">
                        <input
                          type="checkbox"
                          checked={r.side}
                          onChange={(e) => updateRow(r.key, { side: e.target.checked })}
                          className="size-4 accent-[var(--accent)]"
                        />
                        Dodatek do wyboru (np. twaróg albo dżem do naleśników). Pierwszy jest domyślny, w planie można zmienić.
                      </label>
                      {unconvertible ? (
                        <p className="mt-1.5 text-xs text-warn">
                          Brak przelicznika „{r.unit}” na gramy, ten składnik nie liczy się do kalorii.
                        </p>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-sm text-muted">Wyszukaj produkt z katalogu albo dodaj własny.</p>
            )}
            <IngredientPicker householdId={householdId} onPick={addIngredient} />
          </Card>

          <Card className="p-4">
            <p className="mb-3 text-sm font-medium text-muted">Na porcję (liczone automatycznie)</p>
            <MacroSummary
              kcal={nutrition.perServing.kcal}
              protein={nutrition.perServing.protein}
              fat={nutrition.perServing.fat}
              carbs={nutrition.perServing.carbs}
            />
          </Card>

          <Card className="space-y-4 p-4">
            <Field label="Kroki" hint="Każdy krok w nowej linii.">
              <Textarea
                value={steps}
                onChange={(e) => setSteps(e.target.value)}
                rows={6}
                placeholder={"Pokrój kurczaka i cebulę.\nPodsmaż na oliwie 5 minut.\nDodaj przyprawy i mleczko kokosowe…"}
              />
            </Field>
            <div className="space-y-1.5">
              <span className="text-sm font-medium text-muted">Tagi</span>
              <div className="flex flex-wrap gap-1.5">
                {[...new Set([...tags, ...TAG_SUGGESTIONS])].map((t) => {
                  const on = tags.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleTag(t)}
                      className={cn(
                        "rounded-full px-3 py-1 text-xs font-medium transition",
                        on ? "bg-accent text-accent-fg" : "bg-surface-2 text-muted",
                      )}
                      aria-pressed={on}
                    >
                      #{t}
                    </button>
                  );
                })}
              </div>
              <Input
                value={tagDraft}
                onChange={(e) => setTagDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    e.preventDefault();
                    addTagDraft();
                  }
                }}
                onBlur={addTagDraft}
                placeholder="własny tag + Enter"
                maxLength={30}
              />
            </div>
            <Field label="Notatki">
              <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="np. dzieci wolą bez chili" />
            </Field>
            <Field label="Źródło (link)">
              <Input type="url" value={sourceUrl} onChange={(e) => setSourceUrl(e.target.value)} placeholder="https://…" />
            </Field>
          </Card>
        </div>
      </div>

      <div className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/90 px-4 pt-3 backdrop-blur-xl md:static md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
        {error ? <p className="mb-2 text-center text-sm text-danger md:text-left">{error}</p> : null}
        <div className="mx-auto max-w-3xl pb-3 md:pb-0">
          <Button type="submit" size="lg" className="w-full md:w-auto" disabled={pending || uploading}>
            {pending ? <Loader2 className="size-5 animate-spin" /> : null}
            {recipe?.id ? "Zapisz zmiany" : "Zapisz przepis"}
          </Button>
        </div>
      </div>
    </form>
  );
}

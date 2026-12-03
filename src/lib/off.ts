/**
 * Open Food Facts: otwarta baza produktów ze sklepów (wartości z etykiet). Bez AI.
 * Zapytania idą przez nasz serwer (/api/produkty), który przedstawia się nazwą aplikacji, jak prosi OFF.
 */

export type OffProduct = {
  code: string;
  name: string;
  brand: string | null;
  /** np. „500 g”, „4 x 45 g” */
  quantity: string | null;
  /** wartości na 100 g */
  kcal: number;
  protein: number;
  fat: number;
  carbs: number;
  /** waga porcji/sztuki z etykiety w gramach (null = nieznana) */
  servingGrams: number | null;
};

function num(v: unknown): number | null {
  const n = typeof v === "string" ? Number(v.replace(",", ".")) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function text(v: unknown): string | null {
  if (Array.isArray(v)) return text(v[0]);
  if (typeof v !== "string") return null;
  const t = v.trim().replace(/\s+/g, " ");
  return t ? t : null;
}

const round = (n: number) => Math.round(n * 10) / 10;

/** Produkt z odpowiedzi OFF (różne wersje API) albo null, gdy brak nazwy lub kcal na 100 g. */
export function normalizeOffProduct(raw: unknown): OffProduct | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as Record<string, unknown>;
  const n = (p.nutriments ?? {}) as Record<string, unknown>;
  const name = text(p.product_name_pl) ?? text(p.product_name) ?? text(p.generic_name_pl) ?? text(p.generic_name);
  let kcal = num(n["energy-kcal_100g"]);
  if (kcal === null) {
    const kj = num(n["energy-kj_100g"]) ?? num(n["energy_100g"]);
    kcal = kj === null ? null : kj / 4.184;
  }
  if (!name || kcal === null || kcal > 950) return null;
  const serving = num(p.serving_quantity);
  const servingUnit = text(p.serving_quantity_unit);
  return {
    code: String(p.code ?? p._id ?? ""),
    name: name.slice(0, 80),
    brand: text(p.brands)?.split(",")[0].trim().slice(0, 40) ?? null,
    quantity: text(p.quantity)?.slice(0, 30) ?? null,
    kcal: Math.round(kcal),
    protein: round(num(n.proteins_100g) ?? 0),
    fat: round(num(n.fat_100g) ?? 0),
    carbs: round(num(n.carbohydrates_100g) ?? 0),
    servingGrams: serving && serving > 0 && serving < 5000 && (!servingUnit || servingUnit === "g" || servingUnit === "ml") ? serving : null,
  };
}

/** Nazwa do katalogu: produkt + marka (gdy nazwa jej nie zawiera). */
export function offDisplayName(p: Pick<OffProduct, "name" | "brand">) {
  if (!p.brand || p.name.toLocaleLowerCase("pl").includes(p.brand.toLocaleLowerCase("pl"))) return p.name;
  return `${p.name} (${p.brand})`.slice(0, 80);
}

/** Wyszukiwanie z telefonu: kod kreskowy albo nazwa. */
export async function searchOff(query: string): Promise<{ products?: OffProduct[]; error?: string }> {
  if (typeof navigator !== "undefined" && !navigator.onLine) return { error: "Bez internetu nie da się szukać w Open Food Facts." };
  const q = query.trim();
  if (q.length < 2) return { error: "Wpisz nazwę produktu albo kod kreskowy." };
  try {
    const res = await fetch(`/api/produkty?q=${encodeURIComponent(q)}`);
    const data = (await res.json()) as { products?: OffProduct[]; error?: string };
    if (!res.ok) return { error: data.error ?? "Open Food Facts nie odpowiada. Spróbuj za chwilę." };
    return { products: data.products ?? [] };
  } catch {
    return { error: "Open Food Facts nie odpowiada. Spróbuj za chwilę." };
  }
}

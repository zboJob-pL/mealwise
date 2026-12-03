/** Jednostki dostępne w przepisach. */
export const UNITS = [
  "g",
  "kg",
  "ml",
  "l",
  "szt.",
  "łyżka",
  "łyżeczka",
  "szklanka",
  "szczypta",
  "ząbek",
  "kromka",
  "plaster",
  "puszka",
  "opak.",
] as const;

export type Unit = (typeof UNITS)[number];

/** Przeliczniki niezależne od produktu (w gramach, dla wody i podobnych gęstości). */
const GENERIC_GRAMS: Record<string, number> = {
  g: 1,
  kg: 1000,
  ml: 1,
  l: 1000,
  łyżka: 15,
  łyżeczka: 5,
  szklanka: 250,
  szczypta: 0.5,
};

export type Conversions = Record<string, number>;

/**
 * Zamienia ilość na gramy. Najpierw przelicznik produktu (np. 1 szt. cebuli = 110 g),
 * potem przelicznik ogólny. Zwraca null, gdy nie da się przeliczyć (np. „szt.” bez przelicznika).
 */
export function toGrams(amount: number, unit: string, conversions: Conversions = {}): number | null {
  if (!Number.isFinite(amount) || amount <= 0) return null;
  const specific = conversions[unit];
  if (specific) return amount * specific;
  if (unit === "kg" || unit === "l") {
    const base = conversions[unit === "kg" ? "g" : "ml"];
    if (base) return amount * 1000 * base;
  }
  const generic = GENERIC_GRAMS[unit];
  return generic ? amount * generic : null;
}

/** Formatowanie liczby po polsku, bez zbędnych zer. */
export function formatAmount(n: number) {
  const rounded = n >= 100 ? Math.round(n) : Math.round(n * 10) / 10;
  return rounded.toLocaleString("pl-PL", { maximumFractionDigits: 1 });
}

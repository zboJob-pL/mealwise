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

/** Odmiana jednostek: [1, 2–4, 5+, ułamki]. Jednostki skrócone (g, ml, szt.) się nie zmieniają. */
const UNIT_FORMS: Record<string, [string, string, string, string]> = {
  łyżka: ["łyżka", "łyżki", "łyżek", "łyżki"],
  łyżeczka: ["łyżeczka", "łyżeczki", "łyżeczek", "łyżeczki"],
  szklanka: ["szklanka", "szklanki", "szklanek", "szklanki"],
  szczypta: ["szczypta", "szczypty", "szczypt", "szczypty"],
  ząbek: ["ząbek", "ząbki", "ząbków", "ząbka"],
  kromka: ["kromka", "kromki", "kromek", "kromki"],
  plaster: ["plaster", "plastry", "plastrów", "plastra"],
  puszka: ["puszka", "puszki", "puszek", "puszki"],
  porcja: ["porcja", "porcje", "porcji", "porcji"],
};

/** Jednostka w poprawnej formie dla liczby, np. 1 łyżka, 2 łyżki, 5 łyżek, 1,5 łyżki. */
export function unitFor(n: number, unit: string) {
  const forms = UNIT_FORMS[unit];
  if (!forms) return unit;
  if (!Number.isInteger(Math.round(n * 1000) / 1000)) return forms[3];
  const i = Math.round(n);
  if (i === 1) return forms[0];
  const last = i % 10;
  const lastTwo = i % 100;
  if (last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14)) return forms[1];
  return forms[2];
}

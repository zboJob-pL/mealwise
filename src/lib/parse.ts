/** Liczba z pola tekstowego, akceptuje polski przecinek ("1,5"). Puste → 0. */
export function parseDecimal(value: string | number | null | undefined): number {
  if (typeof value === "number") return value;
  if (!value) return 0;
  const n = Number(String(value).replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) ? n : NaN;
}

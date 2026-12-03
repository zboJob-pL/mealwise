/** Daty jako "YYYY-MM-DD" (bez stref czasowych, liczone w UTC). */
export function addDays(date: string, n: number) {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export function diffDays(a: string, b: string) {
  return Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000);
}

export function dateRange(start: string, days: number) {
  return Array.from({ length: days }, (_, i) => addDays(start, i));
}

/** Dzisiejsza data w strefie Europe/Warsaw. */
export function todayPL(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Warsaw" }).format(now);
}

/** Poniedziałek tygodnia, w którym jest data. */
export function mondayOf(date: string) {
  const dow = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 = niedziela
  return addDays(date, dow === 0 ? -6 : 1 - dow);
}

export function formatDayPL(date: string, opts: Intl.DateTimeFormatOptions = { weekday: "long", day: "numeric", month: "long" }) {
  return new Intl.DateTimeFormat("pl-PL", { ...opts, timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}

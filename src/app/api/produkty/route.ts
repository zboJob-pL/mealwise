import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { normalizeOffProduct, type OffProduct } from "@/lib/off";

/** OFF prosi o przedstawienie się nazwą aplikacji (bez danych użytkownika). */
const HEADERS = { "User-Agent": "Mealwise/1.0 (+https://github.com/zboJob-pL/mealwise)", Accept: "application/json" };
const FIELDS =
  "code,product_name,product_name_pl,generic_name,generic_name_pl,brands,quantity,serving_quantity,serving_quantity_unit,nutriments";
const TIMEOUT_MS = 8000;
const DAY = 86400;

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(TIMEOUT_MS), next: { revalidate: DAY } });
  if (!res.ok) throw new Error(`OFF ${res.status}`);
  return res.json();
}

function products(list: unknown): OffProduct[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  return list
    .map(normalizeOffProduct)
    .filter((p): p is OffProduct => {
      if (!p) return false;
      const key = `${p.name}|${p.brand}|${p.kcal}`.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 20);
}

/** Kod kreskowy: jeden produkt. */
async function byCode(code: string) {
  const data = (await getJson(`https://world.openfoodfacts.org/api/v2/product/${code}.json?fields=${FIELDS}`)) as {
    product?: unknown;
  };
  return products(data.product ? [{ code, ...(data.product as object) }] : []);
}

/** Nazwa: najpierw nowa wyszukiwarka OFF, potem stara (polska strona, tylko na przycisk, nie przy każdej literze). */
async function byName(q: string) {
  try {
    const data = (await getJson(
      `https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&langs=pl,en&page_size=25&fields=${FIELDS}`,
    )) as { hits?: unknown };
    const found = products(data.hits);
    if (found.length > 0) return found;
  } catch {
    // stara wyszukiwarka poniżej
  }
  const data = (await getJson(
    `https://pl.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(q)}&search_simple=1&action=process&json=1&page_size=25&fields=${FIELDS}`,
  )) as { products?: unknown };
  return products(data.products);
}

export async function GET(req: NextRequest) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims?.sub) return NextResponse.json({ error: "Zaloguj się." }, { status: 401 });

  const q = (req.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  if (q.length < 2) return NextResponse.json({ error: "Wpisz nazwę produktu albo kod kreskowy." }, { status: 400 });
  try {
    const code = q.replace(/\s/g, "");
    const list = /^\d{8,14}$/.test(code) ? await byCode(code) : await byName(q);
    return NextResponse.json({ products: list }, { headers: { "Cache-Control": "private, max-age=3600" } });
  } catch {
    return NextResponse.json({ error: "Open Food Facts nie odpowiada. Spróbuj za chwilę." }, { status: 502 });
  }
}

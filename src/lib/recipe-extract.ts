/** Wyciąganie danych przepisu ze strony: schema.org/Recipe (JSON-LD) i czysty tekst. */

type JsonLd = Record<string, unknown>;

export function findJsonLdRecipe(html: string): JsonLd | null {
  const re = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  for (const m of html.matchAll(re)) {
    try {
      const found = searchRecipe(JSON.parse(m[1].trim()));
      if (found) return found;
    } catch {
      // uszkodzony JSON-LD: pomijamy
    }
  }
  return null;
}

function searchRecipe(node: unknown): JsonLd | null {
  if (Array.isArray(node)) {
    for (const n of node) {
      const r = searchRecipe(n);
      if (r) return r;
    }
    return null;
  }
  if (node && typeof node === "object") {
    const obj = node as JsonLd;
    const type = obj["@type"];
    if (type === "Recipe" || (Array.isArray(type) && type.includes("Recipe"))) return obj;
    if (obj["@graph"]) return searchRecipe(obj["@graph"]);
  }
  return null;
}

/** Tekst strony bez skryptów, stylów i nawigacji, przycięty do limitu znaków. */
export function htmlToText(html: string, limit = 40_000) {
  const text = html
    .replace(/<(script|style|noscript|svg|nav|footer|header|form|iframe)[\s\S]*?<\/\1>/gi, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/[ \t]+/g, " ")
    .replace(/ *\n */g, "\n")
    .replace(/\n\s*\n+/g, "\n")
    .trim();
  return text.slice(0, limit);
}

export function pageTitle(html: string) {
  return html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.trim() ?? "";
}

export function ogImage(html: string): string | null {
  return (
    html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i)?.[1] ??
    html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i)?.[1] ??
    null
  );
}

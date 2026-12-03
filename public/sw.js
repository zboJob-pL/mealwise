// Mealwise service worker: szybkie ładowanie i podstawowy tryb offline.
// - statyczne zasoby Next.js: cache-first (mają hasz w nazwie)
// - strony: network-first, przy braku sieci ostatnia zapisana wersja albo /offline
// Zapytania do Supabase i akcje serwerowe (POST) nie są cache'owane.
const VERSION = "v2";
const STATIC_CACHE = `mealwise-static-${VERSION}`;
const PAGE_CACHE = `mealwise-pages-${VERSION}`;
// Zdjęcia przepisów: adresy z Supabase są podpisywane przy każdym wyświetleniu (zmienia się token),
// więc bez tego telefon pobierałby te same zdjęcia za każdym razem. Klucz = ścieżka bez tokenu.
const PHOTO_CACHE = "mealwise-photos";
const PHOTO_PATH = "/storage/v1/object/sign/recipe-photos/";
const PHOTO_LIMIT = 120;
const OFFLINE_URL = "/offline";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(PAGE_CACHE).then((cache) => cache.add(new Request(OFFLINE_URL, { cache: "reload" }))).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => ![STATIC_CACHE, PAGE_CACHE, PHOTO_CACHE].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.hostname.endsWith(".supabase.co") && url.pathname.startsWith(PHOTO_PATH)) {
    event.respondWith(cachedPhoto(request, url));
    return;
  }
  if (url.origin !== self.location.origin) return;

  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(STATIC_CACHE).then((c) => c.put(request, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok && !url.pathname.startsWith("/auth")) {
            const copy = res.clone();
            caches.open(PAGE_CACHE).then((c) => c.put(request, copy));
          }
          return res;
        })
        .catch(
          async () =>
            (await caches.match(request)) ||
            (await sameShape(url)) ||
            (await caches.match(OFFLINE_URL)) ||
            Response.error(),
        ),
    );
  }
});

// Przepis (także dodany bez internetu) czyta dane z bazy w telefonie, a id bierze z adresu,
// więc bez sieci wystarczy zapisana strona dowolnego innego przepisu.
const RECIPE_PAGE = /^\/przepisy\/[0-9a-f-]{36}(\/edytuj)?$/i;
async function sameShape(url) {
  const m = url.pathname.match(RECIPE_PAGE);
  if (!m) return undefined;
  const cache = await caches.open(PAGE_CACHE);
  for (const key of await cache.keys()) {
    const k = new URL(key.url).pathname.match(RECIPE_PAGE);
    if (k && (k[1] || "") === (m[1] || "")) {
      const res = await cache.match(key);
      const shellId = new URL(key.url).pathname.split("/")[2];
      const html = (await res.text()).replace("<head>", `<head><meta name="mw-shell" content="${shellId}">`);
      return new Response(html, { status: 200, headers: res.headers });
    }
  }
  return undefined;
}

async function cachedPhoto(request, url) {
  const key = url.origin + url.pathname;
  const cache = await caches.open(PHOTO_CACHE);
  const hit = await cache.match(key);
  if (hit) return hit;
  // Storage Supabase obsługuje CORS: zwykła odpowiedź pozwala sprawdzić status i nie zapisać błędu.
  const res = await fetch(url.href, { mode: "cors", credentials: "omit" }).catch(() => fetch(request));
  if (res.ok) {
    await cache.put(key, res.clone());
    const keys = await cache.keys();
    if (keys.length > PHOTO_LIMIT) await Promise.all(keys.slice(0, keys.length - PHOTO_LIMIT).map((k) => cache.delete(k)));
  }
  return res;
}

/* eslint-disable @typescript-eslint/no-require-imports */
/**
 * Generuje ekrany startowe iPhone'a (apple-touch-startup-image) do public/splash/.
 * Uruchom: node scripts/generate-splash.cjs  (wymaga Playwrighta z Chromium)
 * Lista rozdzielczości jest wspólna z src/lib/splash.ts.
 */
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const root = path.join(__dirname, "..");
const src = fs.readFileSync(path.join(root, "src/lib/splash.ts"), "utf8");
const screens = [...src.matchAll(/\[(\d+), (\d+), (\d)\]/g)].map((m) => m.slice(1).map(Number));
const font = fs
  .readFileSync(path.join(root, "node_modules/@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2"))
  .toString("base64");

const html = `<!doctype html><html><head><style>
@font-face{font-family:J;src:url(data:font/woff2;base64,${font}) format("woff2");font-weight:200 800}
html,body{margin:0;height:100%}
body{background:#ff6a2b;display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:J}
svg{width:34vw;height:34vw;margin-top:-6vh}
p{margin:4vw 0 0;color:#fff;font-weight:800;font-size:9vw;letter-spacing:-0.02em}
</style></head><body>
<svg viewBox="96 110 320 300" xmlns="http://www.w3.org/2000/svg">
  <path d="M120 262h272c0 75-61 136-136 136s-136-61-136-136z" fill="#fff"/>
  <path d="M256 236c-4-52 26-98 82-112 6 56-26 104-82 112z" fill="#ffd9c2"/>
  <path d="M244 236c-30-34-78-42-112-18 26 34 74 42 112 18z" fill="#fff0e6"/>
  <rect x="100" y="250" width="312" height="24" rx="12" fill="#fff"/>
</svg>
<p>Mealwise</p>
</body></html>`;

(async () => {
  const out = path.join(root, "public/splash");
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  for (const [w, h, dpr] of screens) {
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
    await page.setContent(html);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: path.join(out, `${w * dpr}x${h * dpr}.png`) });
    await page.close();
  }
  await browser.close();
  console.log(`${screens.length} ekranów w public/splash`);
})();

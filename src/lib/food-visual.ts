/** Wygląd dania bez zdjęcia: emoji dobrane po nazwie i tagach + ciepły odcień tła. */

const RULES: [RegExp, string][] = [
  [/naleśnik|pancake|plack/, "🥞"],
  [/tiramisu|deser|ciast|sernik|brownie|muffin/, "🍰"],
  [/omlet|jajeczn|jajk|frittat|szakszuk|shakshuk/, "🍳"],
  [/spaghetti|makaron|pasta|lasagn|penne|tagliatelle|carbonara|bolognese/, "🍝"],
  [/curry|dal\b|tikka/, "🍛"],
  [/sałat/, "🥗"],
  [/zup|krem z|rosół|barszcz|żurek/, "🍲"],
  [/pizz/, "🍕"],
  [/burger/, "🍔"],
  [/tortill|wrap|burrito|kebab/, "🌯"],
  [/sushi/, "🍣"],
  [/pstrąg|łoso|dorsz|ryb|tuńczyk|krewet|makrel/, "🐟"],
  [/kurczak|indyk|drob/, "🍗"],
  [/wołow|stek|schab|wieprz|mielon/, "🥩"],
  [/owsian|granola|płatk|jogurt|skyr|twaro|serek|budyń/, "🥣"],
  [/kanapk|tost|chleb|bułk|grzank/, "🥪"],
  [/ryż|risotto/, "🍚"],
  [/smoothie|koktajl|shake/, "🥤"],
  [/warzyw|leczo|ratatouille|wege/, "🥦"],
];

export function foodEmoji(name: string, tags: string[] = []) {
  const text = `${name} ${tags.join(" ")}`.toLowerCase();
  return RULES.find(([re]) => re.test(text))?.[1] ?? "🍽️";
}

const TINTS = ["#ff8a4c", "#f2b33d", "#3cbf86", "#7c8cf8", "#f06f8a", "#b07cf8"];

/** Kolor tła dla dania (stały dla tej samej nazwy). */
export function foodTint(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TINTS[h % TINTS.length];
}

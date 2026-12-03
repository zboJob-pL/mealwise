export type ThemeChoice = "light" | "dark" | "system";

export const THEME_KEY = "mw-theme";
export const THEME_COLORS = { light: "#faf7f3", dark: "#14110f" } as const;

/**
 * Skrypt uruchamiany w <head> przed pierwszym malowaniem: ustawia wybrany motyw,
 * żeby po starcie aplikacji nie mignął zły kolor. Działa offline (localStorage).
 */
export const themeInitScript = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");if(t==="light"||t==="dark"){document.documentElement.dataset.theme=t;var c=t==="dark"?"${THEME_COLORS.dark}":"${THEME_COLORS.light}";document.querySelectorAll('meta[name="theme-color"]').forEach(function(m){m.setAttribute("content",c);m.removeAttribute("media")})}}catch(e){}})();`;

/** Zapisuje wybór i od razu go stosuje. */
export function applyTheme(choice: ThemeChoice) {
  try {
    if (choice === "system") localStorage.removeItem(THEME_KEY);
    else localStorage.setItem(THEME_KEY, choice);
  } catch {}
  const root = document.documentElement;
  if (choice === "system") delete root.dataset.theme;
  else root.dataset.theme = choice;
  const dark =
    choice === "dark" || (choice === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    m.setAttribute("content", dark ? THEME_COLORS.dark : THEME_COLORS.light);
    m.removeAttribute("media");
  });
}

export function readTheme(): ThemeChoice {
  try {
    const t = localStorage.getItem(THEME_KEY);
    return t === "light" || t === "dark" ? t : "system";
  } catch {
    return "system";
  }
}

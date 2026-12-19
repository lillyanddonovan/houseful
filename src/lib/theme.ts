export const THEME_STORAGE_KEY = "houseful-theme";
export const THEME_COOKIE_KEY = "houseful_theme";

export type ThemeChoice = "light" | "dark" | "system";

export const THEME_CHOICES: ThemeChoice[] = ["light", "dark", "system"];

export function isThemeChoice(value: unknown): value is ThemeChoice {
  return value === "light" || value === "dark" || value === "system";
}

/**
 * Runs before paint so the chosen theme is on <html> when the first frame
 * renders. Kept dependency-free because it is inlined into the document.
 * The device cookie is the server-renderable source of truth; localStorage
 * keeps older choices working and is kept in sync.
 */
export function themeInitScript(initialTheme?: string | null) {
  const initial = isThemeChoice(initialTheme) ? initialTheme : null;
  return `(function(){try{var k="${THEME_STORAGE_KEY}";var c=${JSON.stringify(initial)};if(c!=="light"&&c!=="dark"&&c!=="system"){c=null;}if(!c){try{var s=localStorage.getItem(k);if(s==="light"||s==="dark"||s==="system"){c=s;}}catch(e){}}if(!c){c="system";}try{localStorage.setItem(k,c);}catch(e){}try{document.cookie="${THEME_COOKIE_KEY}="+c+"; path=/; max-age=34560000; SameSite=Lax";}catch(e){}var d=c==="dark"||(c==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;r.setAttribute("data-theme",d?"dark":"light");r.style.colorScheme=d?"dark":"light";}catch(e){}})();`;
}

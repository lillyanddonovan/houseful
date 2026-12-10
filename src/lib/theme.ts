export const THEME_STORAGE_KEY = "houseful-theme";

export type ThemeChoice = "light" | "dark" | "system";

export const THEME_CHOICES: ThemeChoice[] = ["light", "dark", "system"];

/**
 * Runs before paint so the chosen theme is on <html> when the first frame
 * renders. Kept dependency-free because it is inlined into the document.
 */
export const themeInitScript = `(function(){try{var k="${THEME_STORAGE_KEY}";var c=localStorage.getItem(k);if(c!=="light"&&c!=="dark"&&c!=="system"){c="system";}var d=c==="dark"||(c==="system"&&window.matchMedia("(prefers-color-scheme: dark)").matches);var r=document.documentElement;r.setAttribute("data-theme",d?"dark":"light");r.style.colorScheme=d?"dark":"light";}catch(e){}})();`;

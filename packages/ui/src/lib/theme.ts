import { useSyncExternalStore } from "react";

/** "system" = lo que diga el celular o la computadora (claro u oscuro). */
export type Theme = "system" | "light" | "dark";

/**
 * Mismo nombre que lee el script de index.html de cada app, que aplica el tema antes de que se dibuje la página.
 * Se guarda en una cookie, y no solo en localStorage, porque las dos apps están en direcciones distintas y el tema
 * tiene que ser el mismo al pasar de una a otra. localStorage queda para avisarles a las otras pestañas de esta app.
 */
const STORAGE_KEY = "finwish-theme";
const ONE_YEAR = 365 * 24 * 3600;

const parse = (value: string | null | undefined): Theme => (value === "light" || value === "dark" ? value : "system");
const listeners = new Set<() => void>();

/** El valor vive en <html data-theme>: es lo que miran los estilos, así nunca se desincroniza. */
const current = () => parse(document.documentElement.dataset.theme);

function apply(theme: Theme) {
  if (theme === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  listeners.forEach((notify) => notify());
}

/** Cambia el tema. Es una preferencia de este navegador (de las dos apps), no de la cuenta. */
export function setTheme(theme: Theme) {
  apply(theme);
  document.cookie = `${STORAGE_KEY}=${theme}; path=/; max-age=${ONE_YEAR}; samesite=lax`;
  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* almacenamiento bloqueado: las otras pestañas se enteran al recargar */
  }
}

/** Llamar una vez al arrancar la app: si el tema se cambia en otra pestaña, esta lo acompaña. */
export function followThemeAcrossTabs() {
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY || event.key === null) apply(parse(event.newValue));
  });
}

export function useTheme(): Theme {
  return useSyncExternalStore((notify) => {
    listeners.add(notify);
    return () => listeners.delete(notify);
  }, current);
}

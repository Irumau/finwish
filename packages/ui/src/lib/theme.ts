import { useSyncExternalStore } from "react";

/** "system" = lo que diga el celular o la computadora (claro u oscuro). */
export type Theme = "system" | "light" | "dark";

/** Misma clave que lee el script de index.html de cada app, que aplica el tema antes de que se dibuje la página. */
const STORAGE_KEY = "finwish-theme";

const parse = (value: string | null | undefined): Theme => (value === "light" || value === "dark" ? value : "system");
const listeners = new Set<() => void>();

/** El valor vive en <html data-theme>: es lo que miran los estilos, así nunca se desincroniza. */
const current = () => parse(document.documentElement.dataset.theme);

function apply(theme: Theme) {
  if (theme === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
  listeners.forEach((notify) => notify());
}

/** Cambia el tema. Es una preferencia de este navegador, no de la cuenta. */
export function setTheme(theme: Theme) {
  apply(theme);
  try {
    if (theme === "system") localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* almacenamiento bloqueado: el tema dura hasta recargar */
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

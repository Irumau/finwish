import { create } from "zustand";

/** "system" = lo que diga el celular o la computadora (claro u oscuro). */
export type ThemeChoice = "system" | "light" | "dark";

/** Misma clave que lee el script de index.html, que aplica el tema antes de que se dibuje la página. */
const STORAGE_KEY = "finwish-theme";

const parse = (value: string | null | undefined): ThemeChoice => (value === "light" || value === "dark" ? value : "system");

function apply(theme: ThemeChoice) {
  if (theme === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = theme;
}

/** Tema elegido. Es una preferencia de este navegador, no de la cuenta: se guarda en localStorage. */
export const useTheme = create<{ theme: ThemeChoice; setTheme: (theme: ThemeChoice) => void }>((set) => ({
  theme: parse(document.documentElement.dataset.theme),
  setTheme: (theme) => {
    apply(theme);
    set({ theme });
    try {
      if (theme === "system") localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, theme);
    } catch {
      /* almacenamiento bloqueado: el tema dura hasta recargar */
    }
  },
}));

// Si se cambia en otra pestaña, esta lo acompaña
window.addEventListener("storage", (event) => {
  if (event.key !== STORAGE_KEY && event.key !== null) return;
  const theme = parse(event.newValue);
  apply(theme);
  useTheme.setState({ theme });
});

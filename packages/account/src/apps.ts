import { createContext, useContext } from "react";

/** Las dos apps de FinWish. Comparten cuenta, sesión y navegación, pero cada una vive en su propia dirección. */
export type AppName = "expenses" | "wishlist";

/** Acepta una dirección completa ("https://…") o una ruta de este mismo sitio ("/wishlist"), sin barra final. */
export const absolute = (address: string) => new URL(address, window.location.origin).href.replace(/\/$/, "");

export const APP_URLS: Record<AppName, string> = {
  expenses: absolute(import.meta.env.VITE_EXPENSES_URL ?? "http://localhost:5173"),
  wishlist: absolute(import.meta.env.VITE_WISHLIST_URL ?? "http://localhost:5174"),
};

/** Una pantalla de cualquiera de las dos apps: `appHref("wishlist", "/perfil")`. */
export const appHref = (app: AppName, path = "/") => `${APP_URLS[app]}${path}`;

export const AppContext = createContext<AppName>("wishlist");

/** En cuál de las dos apps estamos. */
export const useAppName = () => useContext(AppContext);

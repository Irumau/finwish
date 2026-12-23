import { createContext, useContext } from "react";

/** Las dos apps de FinWish. Comparten cuenta, sesión y navegación, pero cada una vive en su propia dirección. */
export type AppName = "expenses" | "wishlist";

export const APP_URLS: Record<AppName, string> = {
  expenses: import.meta.env.VITE_EXPENSES_URL ?? "http://localhost:5173",
  wishlist: import.meta.env.VITE_WISHLIST_URL ?? "http://localhost:5174",
};

export const AppContext = createContext<AppName>("wishlist");

/** En cuál de las dos apps estamos. */
export const useAppName = () => useContext(AppContext);

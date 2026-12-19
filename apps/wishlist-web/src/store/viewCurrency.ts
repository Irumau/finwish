import { create } from "zustand";

/**
 * Moneda en la que el usuario elige MIRAR los precios (solo visual). `null` = su moneda base.
 * No cambia ningún dato guardado ni la moneda del perfil; se pierde al recargar la página.
 */
type ViewCurrencyState = {
  viewCurrency: string | null;
  setViewCurrency: (currency: string | null) => void;
};

export const useViewCurrency = create<ViewCurrencyState>((set) => ({
  viewCurrency: null,
  setViewCurrency: (viewCurrency) => set({ viewCurrency }),
}));

import { useQuery } from "@tanstack/react-query";
import { api } from "../../services/api";
import { convertForDisplay } from "../../lib/convertDisplay";
import { formatMoney } from "../../lib/format";
import { useViewCurrency } from "../../store/viewCurrency";

/** Tasas de cambio: cambian poco, así que se reutilizan 30 minutos (todas las tarjetas comparten esta consulta). */
export function useRates() {
  return useQuery({
    queryKey: ["currency", "rates"],
    queryFn: () => api.currency.rates(),
    staleTime: 30 * 60 * 1000,
    retry: 1,
  });
}

/**
 * Devuelve cómo mostrar un importe que está en la moneda base. Si el usuario eligió mirar otra moneda
 * y hay tasas, lo convierte (y marca `approx`); si no, lo muestra en la moneda base como siempre.
 */
export function useDisplayMoney(baseCurrency: string) {
  const viewCurrency = useViewCurrency((s) => s.viewCurrency);
  const { data } = useRates();
  const target = viewCurrency && viewCurrency !== baseCurrency && data ? viewCurrency : null;

  return {
    approx: target !== null,
    format(amountInBase: string): string {
      if (!target || !data) return formatMoney(amountInBase, baseCurrency);
      const converted = convertForDisplay(amountInBase, baseCurrency, target, data.rates);
      return converted === null ? formatMoney(amountInBase, baseCurrency) : `≈ ${formatMoney(converted, target)}`;
    },
  };
}

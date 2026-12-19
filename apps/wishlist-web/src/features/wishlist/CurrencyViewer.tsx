import { SUPPORTED_CURRENCIES } from "@finwish/shared-types";
import { Select } from "../../components/ui";
import { useViewCurrency } from "../../store/viewCurrency";
import { useRates } from "./useDisplayMoney";

/**
 * "Ver precios en…": cambia solo cómo se muestran los importes. No toca la moneda del perfil
 * ni nada guardado. Los valores convertidos son aproximados (tasas del día).
 * Es un control secundario: una sola fila, sin tarjeta, para no empujar la lista hacia abajo.
 */
export function CurrencyViewer({ baseCurrency }: { baseCurrency: string }) {
  const viewCurrency = useViewCurrency((s) => s.viewCurrency);
  const setViewCurrency = useViewCurrency((s) => s.setViewCurrency);
  const { data, isError, isPending } = useRates();
  const current = viewCurrency ?? baseCurrency;
  const updated = data
    ? new Date(data.updatedAt).toLocaleString("es-AR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })
    : null;

  return (
    <section aria-label="Moneda de visualización" className="mb-4 flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-3 md:justify-start">
        <label htmlFor="viewCurrency" className="font-bold text-ink">
          Ver precios en
        </label>
        <div className="w-44 shrink-0">
          <Select
            id="viewCurrency"
            value={current}
            disabled={isPending || isError}
            onChange={(e) => setViewCurrency(e.target.value === baseCurrency ? null : e.target.value)}
          >
            {SUPPORTED_CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {code === baseCurrency ? `${code} (tuya)` : code}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <p className="text-xs text-muted">
        {isError
          ? "Ahora no hay tasas de cambio disponibles. Probá de nuevo más tarde. "
          : viewCurrency && updated
            ? `Solo cambia cómo ves los precios; tus datos siguen en ${baseCurrency}. Valores aproximados, tasas del ${updated}${data?.stale ? " (últimas disponibles)" : ""}. `
            : "Solo cambia cómo ves los precios; no modifica tu moneda ni tus datos. "}
        <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer" className="font-bold text-brand-link underline">
          Tasas por ExchangeRate-API
        </a>
      </p>
    </section>
  );
}

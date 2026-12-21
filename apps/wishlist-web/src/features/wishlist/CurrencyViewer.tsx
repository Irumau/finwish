import { SUPPORTED_CURRENCIES } from "@finwish/shared-types";
import { Select } from "../../components/ui";
import { useViewCurrency } from "../../store/viewCurrency";
import { useRates } from "./useDisplayMoney";

/**
 * "Ver precios en…": cambia solo cómo se muestran los importes. No toca la moneda del perfil
 * ni nada guardado. Los valores convertidos son aproximados (tasas del día).
 * Es un control secundario: una sola fila, sin tarjeta ni texto aclaratorio (la atribución de las tasas va al pie de la
 * página, ver `RatesCredit`). Solo avisa si no hay tasas.
 */
export function CurrencyViewer({ baseCurrency }: { baseCurrency: string }) {
  const viewCurrency = useViewCurrency((s) => s.viewCurrency);
  const setViewCurrency = useViewCurrency((s) => s.setViewCurrency);
  const { isError, isPending } = useRates();
  const current = viewCurrency ?? baseCurrency;

  return (
    <section aria-label="Moneda de visualización" className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-3 md:justify-end">
        <label htmlFor="viewCurrency" className="shrink-0 font-bold text-ink">
          Ver precios en
        </label>
        <div className="min-w-0 max-w-[11rem] flex-1">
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
      {isError ? (
        <p role="status" className="text-xs text-muted">
          Ahora no hay tasas de cambio disponibles. Probá de nuevo más tarde.
        </p>
      ) : null}
    </section>
  );
}

/** Atribución de las tasas de cambio (la pide ExchangeRate-API); va al pie de la lista. */
export function RatesCredit() {
  return (
    <p className="mt-8 pb-2 text-center text-xs text-muted">
      Tasas de cambio por{" "}
      <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener noreferrer" className="font-bold text-brand-link underline">
        ExchangeRate-API
      </a>
    </p>
  );
}

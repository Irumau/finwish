import { SUPPORTED_COUNTRIES, SUPPORTED_CURRENCIES, type SupportedCountry, type SupportedCurrency } from "@finwish/shared-types";
import { Field, Select } from "@finwish/ui";
import { COUNTRY_NAMES, CURRENCY_NAMES } from "../countries";

/** País y moneda, con para qué sirve cada uno. Lo usan el Perfil y el primer ingreso con Google. */
export function RegionFields({
  country,
  currency,
  currencyHint,
  onCountry,
  onCurrency,
}: {
  country: SupportedCountry;
  currency: SupportedCurrency;
  currencyHint: string;
  onCountry: (country: SupportedCountry) => void;
  onCurrency: (currency: SupportedCurrency) => void;
}) {
  return (
    <>
      <Field label="País" htmlFor="countryCode">
        <Select id="countryCode" value={country} onChange={(e) => onCountry(e.target.value as SupportedCountry)}>
          {SUPPORTED_COUNTRIES.map((code) => (
            <option key={code} value={code}>
              {COUNTRY_NAMES[code] ?? code}
            </option>
          ))}
        </Select>
      </Field>
      <p className="-mt-2 text-sm text-muted">Define en qué país buscamos ofertas más baratas para tus deseos.</p>

      <Field label="Moneda" htmlFor="currencyCode">
        <Select id="currencyCode" value={currency} onChange={(e) => onCurrency(e.target.value as SupportedCurrency)}>
          {SUPPORTED_CURRENCIES.map((code) => (
            <option key={code} value={code}>
              {CURRENCY_NAMES[code]}
            </option>
          ))}
        </Select>
      </Field>
      <p className="-mt-2 text-sm text-muted">{currencyHint}</p>
    </>
  );
}

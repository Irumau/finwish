import type { SupportedCountry, SupportedCurrency } from "@finwish/shared-types";

export const COUNTRY_NAMES: Record<string, string> = {
  US: "Estados Unidos",
  ES: "España",
  AR: "Argentina",
  CO: "Colombia",
  CL: "Chile",
};

/** La moneda de cada país: es la que se propone al elegirlo. */
export const COUNTRY_CURRENCY: Record<SupportedCountry, SupportedCurrency> = { US: "USD", ES: "EUR", AR: "ARS", CO: "COP", CL: "CLP" };

// Los navegadores informan varias zonas argentinas con su nombre viejo, sin "Argentina/"
const ZONES: [RegExp, SupportedCountry][] = [
  [/^America\/(Argentina\/.+|Buenos_Aires|Cordoba|Rosario|Mendoza|Jujuy|Catamarca)$/, "AR"],
  [/^America\/Bogota$/, "CO"],
  [/^(America\/(Santiago|Punta_Arenas|Coyhaique)|Pacific\/Easter)$/, "CL"],
  [/^(Europe\/Madrid|Atlantic\/Canary|Africa\/Ceuta)$/, "ES"],
];

/** País probable según la hora del dispositivo. Es solo la opción que aparece elegida: la confirma la persona. */
export function guessCountry(timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone): SupportedCountry {
  return ZONES.find(([zone]) => zone.test(timeZone))?.[1] ?? "US";
}

/** Nombres cortos: en un celular de 320 px "Dólar estadounidense (USD)" se corta. */
export const CURRENCY_NAMES: Record<SupportedCurrency, string> = {
  USD: "Dólar (USD)",
  EUR: "Euro (EUR)",
  ARS: "Peso argentino (ARS)",
  COP: "Peso colombiano (COP)",
  CLP: "Peso chileno (CLP)",
};

// La moneda propia de cada Amazon. Amazon muestra los precios convertidos a la del país desde donde se lo mira
// (pesos desde Argentina, dólares desde el servidor). El producto es compartido y lleva una sola moneda, así que siempre
// se le pide la propia de la tienda; la conversión para mostrarlo la hace la app.
const AMAZON_CURRENCY_BY_DOMAIN: Record<string, string> = {
  "amazon.com": "USD",
  "amazon.com.mx": "MXN",
  "amazon.com.br": "BRL",
  "amazon.es": "EUR",
  "amazon.de": "EUR",
  "amazon.fr": "EUR",
  "amazon.it": "EUR",
  "amazon.nl": "EUR",
  "amazon.co.uk": "GBP",
  "amazon.ca": "CAD",
};

/** Moneda de esa tienda, o undefined si la dirección no es de un Amazon conocido. */
export function amazonCurrency(host: string): string | undefined {
  return AMAZON_CURRENCY_BY_DOMAIN[host.toLowerCase().replace(/^(www|m|smile)\./, "")];
}

/** La preferencia de moneda del sitio, la misma que guarda su menú "idioma y moneda". */
export function amazonCurrencyCookie(url: URL): { name: string; value: string } | null {
  const currency = amazonCurrency(url.hostname);
  return currency ? { name: "i18n-prefs", value: currency } : null;
}

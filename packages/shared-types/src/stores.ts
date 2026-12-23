const IMPORT_STORES = /\b(ubuy|tiendamia|desertcart|ebay)\b/;

/**
 * Tiendas que venden productos del exterior: el precio publicado puede no incluir envío internacional ni impuestos.
 * `country` es el país de la búsqueda (en Estados Unidos eBay es una tienda local).
 */
export function isImportStore(storeName: string, country: string): boolean {
  const name = storeName.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const match = IMPORT_STORES.exec(name);
  return match !== null && !(match[1] === "ebay" && country.toUpperCase() === "US");
}

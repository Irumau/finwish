/** Lo que se le pide a un proveedor de búsqueda. */
export type SearchQuery = {
  query: string; // texto de búsqueda ya limpio
  country: string; // ISO-3166 alfa-2 en mayúsculas: "AR", "CO", ...
  gtin?: string; // código de barras, si el producto lo publica (más fiable que el texto)
};

/** Una oferta tal como la entrega un proveedor. Es dato EXTERNO: siempre se sanea. */
export type RawOffer = {
  storeName: string;
  title: string;
  url: string;
  imageUrl?: string;
  price: number;
  currency: string; // ISO-4217: "ARS", "USD", ...
};

/**
 * Contrato que cumple cada proveedor (Mercado Libre, Google Shopping vía Serper, ...).
 * Agregar uno nuevo = implementar esta interfaz; el resto del sistema no cambia.
 */
export interface SearchProvider {
  readonly id: string;
  /** true si cada búsqueda gasta una cuota limitada (se le aplica presupuesto). */
  readonly paid: boolean;
  /** ¿Tiene sentido consultarlo para este país? (ej. Mercado Libre solo en Latinoamérica) */
  supports(country: string): boolean;
  /** Debe respetar `signal`: si se aborta, tiene que dejar de esperar. */
  search(query: SearchQuery, signal: AbortSignal): Promise<RawOffer[]>;
}

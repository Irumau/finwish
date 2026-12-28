export type PricePoint = { price: number; recordedAt: Date };

export type PricePlan = {
  /** Guardar un punto nuevo en el historial de precios. */
  insertPoint: boolean;
  /** El precio cambió lo bastante como para volver a buscar ofertas (≥ 5 %). */
  significantChange: boolean;
};

/** Con un punto por día alcanza para el gráfico; 20 h deja margen para el desfase del cron. */
const MIN_POINT_GAP_MS = 20 * 60 * 60 * 1000;
export const SIGNIFICANT_CHANGE = 0.05;

const cents = (value: number) => Math.round(value * 100);

/**
 * Un precio en otra moneda no reemplaza al guardado. Varias tiendas convierten sus precios según el país desde donde se
 * las mira, y a un producto lo pueden leer el servidor (Estados Unidos) y el ayudante (Argentina): sin esto pasaría de
 * dólares a pesos y de vuelta, y se romperían el historial y los avisos de baja.
 */
export const sameCurrency = (saved: { currentPrice: string | null; currency: string | null }, currency: string) =>
  saved.currentPrice === null || saved.currency === null || saved.currency === currency;

/**
 * Decide qué hacer con un precio recién leído de un producto que ya tenía uno.
 * Función pura: no toca la base ni la red.
 */
export function planPriceUpdate(args: {
  oldPrice: number | null;
  newPrice: number;
  lastPoint: PricePoint | null;
  now: Date;
}): PricePlan {
  const { oldPrice, newPrice, lastPoint, now } = args;

  const insertPoint =
    lastPoint === null ||
    cents(lastPoint.price) !== cents(newPrice) ||
    now.getTime() - lastPoint.recordedAt.getTime() >= MIN_POINT_GAP_MS;

  const significantChange = oldPrice !== null && oldPrice > 0 && Math.abs(newPrice - oldPrice) / oldPrice >= SIGNIFICANT_CHANGE;

  return { insertPoint, significantChange };
}

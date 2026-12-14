export type PricePoint = { price: number; recordedAt: Date };

export type PricePlan = {
  /** Guardar un punto nuevo en el historial de precios. */
  insertPoint: boolean;
  /** El precio cambió lo bastante como para volver a buscar ofertas (≥ 5 %, o cambió la moneda). */
  significantChange: boolean;
};

/** Con un punto por día alcanza para el gráfico; 20 h deja margen para el desfase del cron. */
const MIN_POINT_GAP_MS = 20 * 60 * 60 * 1000;
export const SIGNIFICANT_CHANGE = 0.05;

const cents = (value: number) => Math.round(value * 100);

/**
 * Decide qué hacer con un precio recién leído de un producto que ya tenía uno.
 * Función pura: no toca la base ni la red.
 */
export function planPriceUpdate(args: {
  oldPrice: number | null;
  oldCurrency: string | null;
  newPrice: number;
  newCurrency: string;
  lastPoint: PricePoint | null;
  now: Date;
}): PricePlan {
  const { oldPrice, oldCurrency, newPrice, newCurrency, lastPoint, now } = args;

  const insertPoint =
    lastPoint === null ||
    cents(lastPoint.price) !== cents(newPrice) ||
    now.getTime() - lastPoint.recordedAt.getTime() >= MIN_POINT_GAP_MS;

  const currencyChanged = oldCurrency !== null && oldCurrency !== newCurrency;
  const significantChange =
    currencyChanged ||
    (oldPrice !== null && oldPrice > 0 && Math.abs(newPrice - oldPrice) / oldPrice >= SIGNIFICANT_CHANGE);

  return { insertPoint: insertPoint || currencyChanged, significantChange };
}

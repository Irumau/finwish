// Regla de las alertas de precio. Lógica pura: la usan el worker (para avisar) y la web (para mostrar la baja).

/** Baja mínima respecto del precio de cuando se guardó el deseo para avisar por correo: evita avisos por centavos. */
export const MIN_PRICE_DROP = 0.03;

/** DROP: bajó desde que se guardó. TARGET: llegó al precio que el usuario quiere pagar (`desiredPrice`). */
export const PRICE_ALERT_KINDS = ["DROP", "TARGET"] as const;
export type PriceAlertKind = (typeof PRICE_ALERT_KINDS)[number];

/** Cuánto bajó, en % entero (12 = 12 %). null si no bajó al menos un 1 %. */
export function priceDropPercent(savedPrice: number | null, price: number | null): number | null {
  if (savedPrice === null || price === null || !(savedPrice > 0) || !(price > 0)) return null;
  const percent = Math.round((1 - price / savedPrice) * 100);
  return percent >= 1 ? percent : null;
}

export type SentPriceAlert = { kind: PriceAlertKind; price: number; desiredPrice: string | null; sentAt: Date };

/**
 * Decide si hay que avisar. Todos los precios van en la moneda del PRODUCTO (la baja se mide en la tienda:
 * un movimiento del tipo de cambio no es una oferta), salvo `desiredPrice`, que solo se compara consigo mismo.
 *
 * Para no repetir el aviso todos los días mientras el precio siga bajo, después de avisar solo se vuelve a avisar si:
 *  - bajó otro 3 % respecto del último aviso, o
 *  - el precio había vuelto a subir por encima del límite y bajó de nuevo, o
 *  - (TARGET) el usuario cambió el precio que quiere pagar.
 */
export function decidePriceAlert(args: {
  price: number;
  /** Precio cuando se guardó el deseo. */
  savedPrice: number | null;
  /** Precio que quiere pagar, convertido a la moneda del producto. */
  targetPrice: number | null;
  /** El mismo, tal como lo escribió el usuario (en su moneda). */
  desiredPrice: string | null;
  /** Avisos ya enviados de este deseo, en la moneda actual del producto. */
  sent: SentPriceAlert[];
  history: { price: number; recordedAt: Date }[];
}): PriceAlertKind | null {
  const { price, savedPrice, targetPrice, desiredPrice, sent, history } = args;
  const latest = (list: SentPriceAlert[]) =>
    list.reduce<SentPriceAlert | null>((a, b) => (a === null || b.sentAt > a.sentAt ? b : a), null);
  const canRepeat = (last: SentPriceAlert | null, limit: number) =>
    last === null ||
    price <= last.price * (1 - MIN_PRICE_DROP) ||
    history.some((point) => point.recordedAt > last.sentAt && point.price > limit);

  if (targetPrice !== null && price <= targetPrice) {
    const last = latest(sent.filter((a) => a.kind === "TARGET"));
    if (last?.desiredPrice !== desiredPrice || canRepeat(last, targetPrice)) return "TARGET";
  }
  if (savedPrice !== null) {
    const limit = savedPrice * (1 - MIN_PRICE_DROP);
    // Un aviso TARGET también cuenta: ya le contamos que el precio está bajo
    if (price <= limit && canRepeat(latest(sent), limit)) return "DROP";
  }
  return null;
}

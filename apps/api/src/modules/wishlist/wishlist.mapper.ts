import type { Product, RelatedOffer, SavingsGoal,WishlistContribution, WishlistItem } from "@finwish/database";
import { monthlyPace } from "@finwish/shared-types";
import { fromCents, toCents } from "../../lib/money";
import { isDataImage, productImagePath } from "../../lib/product-image";
import { convertCents } from "../currency/convert";
import type { RatesSnapshot } from "../currency/exchange-rate.provider";

/** Meta de ahorro tal como la ve el cliente: sin userId. */
export function toPublicSavingsGoal(goal: SavingsGoal) {
  const { userId: _userId, ...rest } = goal; // se descarta userId: el cliente no lo necesita
  return rest;
}

/** Resumen de los aportes de una meta (ver `goalTotals`). */
export type GoalTotals = { saved: string | null; recent: string | null; contributions: number; ageDays: number };

/** Meta de ahorro + su progreso y su ritmo (el saldo no se guarda en la tabla: se calcula a partir de los aportes). */
export function toSavingsGoalWithProgress(goal: SavingsGoal, totals: GoalTotals) {
  const savedCents = toCents(totals.saved);
  const pace = monthlyPace({ ...totals, recent: toCents(totals.recent) });
  const targetCents = toCents(goal.targetAmount);

  return {
    ...toPublicSavingsGoal(goal),
    saved: fromCents(savedCents),
    remaining: fromCents(Math.max(0, targetCents - savedCents)), // nunca negativo
    reached: savedCents >= targetCents,
    monthlyPace: pace === null ? null : fromCents(pace),
  };
}

export function toPublicContribution(c: WishlistContribution) {
  const { userId: _userId, ...rest } = c;
  return rest;
}

export type TrafficLight = "GREEN" | "YELLOW" | "RED";

/** Todo en centavos. Amarillo: ahorrado >= 70 % del precio (saved*10 >= price*7). */
export function getTrafficLight(savedCents: number, priceCents: number): TrafficLight {
  if (savedCents >= priceCents) return "GREEN";
  if (savedCents * 10 >= priceCents * 7) return "YELLOW";
  return "RED";
}


export function toPublicWishlistItem(item: WishlistItem) {
  // userId es interno; los datos manuales se exponen aparte, agrupados en `manual`
  const { userId: _userId, manualTitle: _t, manualPrice: _p, manualCurrency: _c, ...rest } = item;
  return rest;
}

export type PriceSource = "SCRAPED" | "MANUAL";

/**
 * Qué precio manda para este ítem:
 *  1. el que obtuvo el scraper, si el producto lo tiene (dato global, siempre gana);
 *  2. si no, el que cargó el usuario a mano en SU ítem;
 *  3. si no, ninguno.
 * Así un precio manual nunca pisa a uno real, y nunca le llega a otro usuario.
 */
export function resolvePrice(
  product: Pick<Product, "currentPrice" | "currency">,
  item: Pick<WishlistItem, "manualPrice" | "manualCurrency">,
  userCurrency: string,
): { price: string | null; currency: string; source: PriceSource | null } {
  if (product.currentPrice !== null && Number(product.currentPrice) > 0) {
    return { price: product.currentPrice, currency: product.currency ?? userCurrency, source: "SCRAPED" };
  }
  if (item.manualPrice !== null && Number(item.manualPrice) > 0) {
    return { price: item.manualPrice, currency: item.manualCurrency ?? userCurrency, source: "MANUAL" };
  }
  return { price: null, currency: product.currency ?? userCurrency, source: null };
}

export function toPublicProduct(p: Product) {
  const { urlHash: _urlHash, ...rest } = p; // el hash es interno
  // Foto incrustada (base64): no se manda en cada listado; el cliente la pide aparte a esta ruta
  return isDataImage(rest.imageUrl) ? { ...rest, imageUrl: productImagePath(p.id) } : rest;
}

type WishlistItemRow = {
  item: WishlistItem;
  product: Product;
  goal: SavingsGoal | null; // leftJoin: puede no haber meta vinculada
  totals: GoalTotals; // aportes de la meta
  savedPrice: string | null; // precio de la tienda cuando se guardó el deseo
};

/**
 * Ítem tal como lo ve el cliente: ítem + producto + meta con progreso + semáforo.
 * El precio del producto se convierte a la moneda base del usuario con las tasas
 * (`rates`). Si no hay tasas disponibles y la moneda difiere, el semáforo es null.
 */
export function toWishlistItemView(
  row: WishlistItemRow,
  userCurrency: string,
  rates: RatesSnapshot | null,
) {
  const savedCents = toCents(row.totals.saved);
  const effective = resolvePrice(row.product, row.item, userCurrency);
  const productCurrency = effective.currency;
  const priceCents = effective.price ? toCents(effective.price) : null;

  // Precio expresado en la moneda base del usuario
  let priceInBaseCents: number | null = null;
  if (priceCents !== null && priceCents > 0) {
    priceInBaseCents =
      productCurrency === userCurrency
        ? priceCents
        : rates
          ? convertCents(priceCents, productCurrency, userCurrency, rates)
          : null; // sin tasas disponibles: no se puede comparar
  }

  const trafficLight =
    row.goal && priceInBaseCents
      ? getTrafficLight(savedCents, priceInBaseCents)
      : null;

  return {
    ...toPublicWishlistItem(row.item),
    product: toPublicProduct(row.product),
    goal: row.goal ? toSavingsGoalWithProgress(row.goal, row.totals) : null,
    // El cliente muestra el formulario manual cuando `needsManualInput` es true y aún no hay precio
    needsManualInput: row.product.scrapeStatus === "NEEDS_MANUAL_INPUT" || row.product.scrapeStatus === "FAILED",
    priceSource: effective.source,
    manual:
      row.item.manualPrice !== null
        ? { title: row.item.manualTitle, price: row.item.manualPrice, currency: row.item.manualCurrency }
        : null,
    priceInBaseCurrency:
      priceInBaseCents !== null ? fromCents(priceInBaseCents) : null,
    savedPrice: effective.source === "SCRAPED" ? row.savedPrice : null,
    trafficLight,
  };
}

/**
 * Oferta relacionada tal como la ve el cliente. `price` está en la moneda de la tienda;
 * `priceInBaseCurrency` en la del usuario (null si no hay tasas). Sin ids internos ni proveedor.
 * `diffPct` es relativo al producto original: -0.12 = 12 % más barata.
 */
export function toRelatedOfferView(
  offer: RelatedOffer,
  userCurrency: string,
  rates: RatesSnapshot | null,
) {
  let priceInBaseCents: number | null = null;
  if (offer.currency === userCurrency) priceInBaseCents = toCents(offer.price);
  else if (rates) priceInBaseCents = convertCents(toCents(offer.price), offer.currency, userCurrency, rates);

  return {
    storeName: offer.storeName,
    title: offer.title,
    url: offer.url,
    imageUrl: offer.imageUrl,
    price: offer.price,
    currency: offer.currency,
    priceInBaseCurrency: priceInBaseCents !== null ? fromCents(priceInBaseCents) : null,
    diffPct: Number(offer.diffPct),
    match: offer.match,
  };
}

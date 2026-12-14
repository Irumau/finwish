import type { Product, RelatedOffer, SavingsGoal,WishlistContribution, WishlistItem } from "@finwish/database";
import { fromCents, toCents } from "../../lib/money";
import { convertCents } from "../currency/currency.service";
import type { RatesSnapshot } from "../currency/exchange-rate.provider";

/** Meta de ahorro tal como la ve el cliente: sin userId. */
export function toPublicSavingsGoal(goal: SavingsGoal) {
  const { userId: _userId, ...rest } = goal; // se descarta userId: el cliente no lo necesita
  return rest;
}

/**
 * Meta de ahorro + su progreso. `savedCents` es la suma de sus aportes, en centavos
 * (el saldo no se guarda en la tabla: se calcula a partir de los aportes).
 */
export function toSavingsGoalWithProgress(goal: SavingsGoal, savedCents: number) {
  const targetCents = toCents(goal.targetAmount);

  return {
    ...toPublicSavingsGoal(goal),
    saved: fromCents(savedCents),
    remaining: fromCents(Math.max(0, targetCents - savedCents)), // nunca negativo
    reached: savedCents >= targetCents,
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
  const { userId: _userId, ...rest } = item;
  return rest;
}

export function toPublicProduct(p: Product) {
  const { urlHash: _urlHash, ...rest } = p; // el hash es interno
  return rest;
}

type WishlistItemRow = {
  item: WishlistItem;
  product: Product;
  goal: SavingsGoal | null; // leftJoin: puede no haber meta vinculada
  saved: string | null; // sum() de los aportes de la meta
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
  const savedCents = toCents(row.saved);
  const productCurrency = row.product.currency ?? userCurrency;
  const priceCents = row.product.currentPrice
    ? toCents(row.product.currentPrice)
    : null;

  // Precio del producto expresado en la moneda base del usuario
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
    goal: row.goal ? toSavingsGoalWithProgress(row.goal, savedCents) : null,
    priceInBaseCurrency:
      priceInBaseCents !== null ? fromCents(priceInBaseCents) : null,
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

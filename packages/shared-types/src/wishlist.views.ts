import { z } from "zod";
import {
  SAVINGS_GOAL_STATUSES,
  WISHLIST_PRIORITIES,
  WISHLIST_STATUSES,
} from "./wishlist.types";

/**
 * Lo que el API DEVUELVE para la wishlist (vistas de respuesta).
 * El front las usa para validar en runtime lo que llega por la red y, con z.infer,
 * obtener los tipos de TypeScript: una sola fuente de verdad para el contrato.
 *
 * Los importes llegan como TEXTO ("12500.50"): Postgres devuelve numeric como string
 * para no perder precisión. Nunca se convierten a number para operar; se formatean para mostrar.
 */
const money = z.string();

export const SCRAPE_STATUSES = ["PENDING", "COMPLETED", "FAILED", "NEEDS_MANUAL_INPUT"] as const;
export const TRAFFIC_LIGHTS = ["GREEN", "YELLOW", "RED"] as const;
export const PRICE_SOURCES = ["SCRAPED", "MANUAL"] as const;

export const productViewSchema = z.object({
  id: z.uuid(),
  url: z.string(),
  storeName: z.string().nullable(),
  title: z.string().nullable(),
  imageUrl: z.string().nullable(),
  currentPrice: money.nullable(),
  currency: z.string().nullable(),
  scrapeStatus: z.enum(SCRAPE_STATUSES),
  /** Última vez que se confirmó el precio (lectura de la tienda u oferta vista). */
  lastScrapedAt: z.string().nullable(),
});

export const savingsGoalViewSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  targetAmount: money,
  targetDate: z.string().nullable(),
  status: z.enum(SAVINGS_GOAL_STATUSES),
  saved: money,
  remaining: money,
  reached: z.boolean(),
  /** Cuánto se viene aportando por mes. null con menos de dos aportes. */
  monthlyPace: money.nullable(),
});

export const manualDataViewSchema = z.object({
  title: z.string().nullable(),
  price: money,
  currency: z.string(),
});

export const wishlistItemViewSchema = z.object({
  id: z.uuid(),
  productId: z.uuid(),
  savingsGoalId: z.uuid().nullable(),
  desiredPrice: money.nullable(),
  priority: z.enum(WISHLIST_PRIORITIES),
  status: z.enum(WISHLIST_STATUSES),
  targetDate: z.string().nullable(),
  notes: z.string().nullable(),
  createdAt: z.string(),
  product: productViewSchema,
  goal: savingsGoalViewSchema.nullable(),
  /** El producto no pudo leerse solo. Mostrar el formulario manual si además priceSource es null. */
  needsManualInput: z.boolean(),
  priceSource: z.enum(PRICE_SOURCES).nullable(),
  manual: manualDataViewSchema.nullable(),
  /** Precio efectivo convertido a la moneda base del usuario. */
  priceInBaseCurrency: money.nullable(),
  /** Precio de la tienda cuando se guardó el deseo, en la moneda del producto. null con precio manual o sin historial. */
  savedPrice: money.nullable(),
  trafficLight: z.enum(TRAFFIC_LIGHTS).nullable(),
});

export const listWishlistItemsResponseSchema = z.object({
  items: z.array(wishlistItemViewSchema),
  limit: z.number(),
  offset: z.number(),
});

/** Respuesta de PUT/DELETE manual-data y de PATCH de un ítem. */
export const wishlistItemResponseSchema = z.object({ item: wishlistItemViewSchema });

/** Respuesta de POST /wishlist/items (201 o 202 mientras el worker lee el producto). */
export const addWishlistItemResponseSchema = z.object({
  message: z.string(),
  item: wishlistItemViewSchema,
});

/** Respuesta de quedarse con una oferta: el ítem nuevo y, si se reemplazó, el id del que se quitó. */
export const adoptOfferResponseSchema = addWishlistItemResponseSchema.extend({
  replacedItemId: z.uuid().nullable(),
});

export type ProductView = z.infer<typeof productViewSchema>;
export type SavingsGoalView = z.infer<typeof savingsGoalViewSchema>;
export type WishlistItemView = z.infer<typeof wishlistItemViewSchema>;
export type TrafficLight = (typeof TRAFFIC_LIGHTS)[number];
export type ListWishlistItemsResponse = z.infer<typeof listWishlistItemsResponseSchema>;

/** Un aporte a una meta de ahorro (anotación virtual: no mueve dinero real). */
export const contributionViewSchema = z.object({
  id: z.uuid(),
  savingsGoalId: z.uuid(),
  amount: money,
  contributionDate: z.string().nullable(),
  notes: z.string().nullable(),
  financialRecordId: z.uuid().nullable(),
});

export const listContributionsResponseSchema = z.object({
  contributions: z.array(contributionViewSchema),
  limit: z.number(),
  offset: z.number(),
});

/** POST /wishlist/savings-goals: la meta recién creada (todavía sin progreso). */
export const createSavingsGoalResponseSchema = z.object({
  goal: z.object({
    id: z.uuid(),
    name: z.string(),
    targetAmount: money,
    targetDate: z.string().nullable(),
    status: z.enum(SAVINGS_GOAL_STATUSES),
  }),
});

/** GET /wishlist/savings-goals/available: metas con su progreso que no están vinculadas a ningún deseo. */
export const availableGoalsResponseSchema = z.object({ goals: z.array(savingsGoalViewSchema) });

/** PATCH de una meta: devuelve la meta con su progreso. */
export const savingsGoalResponseSchema = z.object({ goal: savingsGoalViewSchema });

/** POST de un aporte: el aporte y la meta con el progreso ya actualizado. */
export const addContributionResponseSchema = z.object({
  contribution: contributionViewSchema,
  goal: savingsGoalViewSchema,
});

export type ContributionView = z.infer<typeof contributionViewSchema>;

/** GET /wishlist/items/:id/price-history. Todo en la moneda de la tienda; los puntos van del más viejo al más nuevo. */
export const priceHistoryResponseSchema = z.object({
  currency: z.string().nullable(),
  /** Precio cuando se guardó el deseo; null si el producto no tiene historial. */
  savedPrice: money.nullable(),
  savedAt: z.string().nullable(),
  points: z.array(z.object({ price: money, recordedAt: z.string() })),
});
export type PriceHistoryResponse = z.infer<typeof priceHistoryResponseSchema>;

export const OFFER_MATCHES = ["exact", "similar"] as const;

/** Una oferta de otra tienda para el mismo producto (`exact`) o uno parecido (`similar`). */
export const relatedOfferViewSchema = z.object({
  storeName: z.string(),
  title: z.string(),
  url: z.string(),
  imageUrl: z.string().nullable(),
  /** Precio en la moneda de la tienda. */
  price: money,
  currency: z.string(),
  /** El mismo precio en la moneda del usuario; null si no hay tasa de cambio disponible. */
  priceInBaseCurrency: money.nullable(),
  /** Relativo al producto guardado: -0.12 = 12 % más barata. */
  diffPct: z.number(),
  match: z.enum(OFFER_MATCHES),
});

/** Qué pasó con las ofertas que devolvió la búsqueda: cuántas llegaron y cuántas descartó cada filtro. */
export const offersSummarySchema = z.object({
  received: z.number(),
  sameStore: z.number(),
  noPrice: z.number(),
  outOfRange: z.number(),
  otherProduct: z.number(),
});

/** GET /wishlist/items/:id/offers. `refreshing`: el worker está (re)calculando; conviene volver a pedir en unos segundos. */
export const offersResponseSchema = z.object({
  country: z.string(),
  computedAt: z.string().nullable(),
  refreshing: z.boolean(),
  /** Resumen de la última búsqueda; null si todavía no hay (o ya venció). */
  summary: offersSummarySchema.nullable(),
  exact: z.array(relatedOfferViewSchema),
  similar: z.array(relatedOfferViewSchema),
});

export type RelatedOfferView = z.infer<typeof relatedOfferViewSchema>;
export type OffersSummary = z.infer<typeof offersSummarySchema>;
export type OffersResponse = z.infer<typeof offersResponseSchema>;

import {
  pgTable, uuid, text, varchar, char, numeric, timestamp, index,
} from 'drizzle-orm/pg-core';

export type OfferSearchStatus = 'OK' | 'EMPTY' | 'ERROR';

/**
 * Una búsqueda de ofertas ya realizada: es la copia DURABLE del caché (Redis es la rápida).
 * La clave `cache_key` es el hash de proveedor + país + consulta (o GTIN), así que es
 * GLOBAL: todos los usuarios que buscan lo mismo comparten una sola fila.
 */
export const offerSearches = pgTable(
  'offer_searches',
  {
    cacheKey: char('cache_key', { length: 64 }).primaryKey(),
    provider: varchar('provider', { length: 30 }).notNull(),
    country: char('country', { length: 2 }).notNull(),
    query: text('query').notNull(),
    status: varchar('status', { length: 10 }).$type<OfferSearchStatus>().notNull(),
    // Precio del producto original cuando se buscó: sirve para detectar cambios de precio.
    mainPrice: numeric('main_price', { precision: 12, scale: 2 }),
    mainCurrency: varchar('main_currency', { length: 3 }),
    searchedAt: timestamp('searched_at', { withTimezone: true }).notNull(),
  },
  (t) => [index('idx_offer_searches_searched_at').on(t.searchedAt)],
);

/** Ofertas devueltas por una búsqueda (precio en la moneda ORIGINAL de la tienda). */
export const productOffers = pgTable(
  'product_offers',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    searchKey: char('search_key', { length: 64 })
      .notNull()
      .references(() => offerSearches.cacheKey, { onDelete: 'cascade' }),
    storeName: varchar('store_name', { length: 100 }).notNull(),
    title: varchar('title', { length: 500 }).notNull(),
    url: text('url').notNull(),
    imageUrl: text('image_url'),
    price: numeric('price', { precision: 12, scale: 2 }).notNull(),
    currency: varchar('currency', { length: 3 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  },
  (t) => [index('idx_product_offers_search_key').on(t.searchKey)],
);

export type OfferSearch = typeof offerSearches.$inferSelect;
export type ProductOffer = typeof productOffers.$inferSelect;

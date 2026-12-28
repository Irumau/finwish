import {
  pgTable, uuid, text, varchar, numeric, date, timestamp, index, check,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';
import { products } from './products';
import { financialRecords } from './finance';
import { savingsGoals } from './savings-goals';

export type WishlistPriority = 'LOW' | 'MEDIUM' | 'HIGH';
export type WishlistStatus = 'SAVING' | 'PURCHASED' | 'ARCHIVED';

/**
 * Tabla `wishlist_items`: el DESEO de un usuario sobre un producto.
 * Une usuario <-> producto: el producto es global (tabla products) y el deseo es personal
 * (prioridad, notas, precio objetivo, fecha meta).
 * Opcionalmente se vincula a UNA meta de ahorro (savings_goals).
 */
export const wishlistItems = pgTable(
  'wishlist_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // RESTRICT: no se puede borrar un producto que alguien tiene en su wishlist.
    productId: uuid('product_id')
      .notNull()
      .references(() => products.id, { onDelete: 'restrict' }),
    // Meta de ahorro vinculada (opcional). `unique` garantiza UNA meta por ítem:
    // una meta no puede financiar dos ítems a la vez (PostgreSQL permite varios NULL).
    // SET NULL: si se borra la meta, el ítem sigue existiendo, solo queda sin vínculo.
    savingsGoalId: uuid('savings_goal_id')
      .unique()
      .references(() => savingsGoals.id, { onDelete: 'set null' }),
    // Umbral del usuario para las alertas de bajada de precio.
    desiredPrice: numeric('desired_price', { precision: 12, scale: 2 }),
    priority: varchar('priority', { length: 10 }).$type<WishlistPriority>().default('MEDIUM'),
    status: varchar('status', { length: 20 }).$type<WishlistStatus>().default('SAVING'),
    targetDate: date('target_date'),
    notes: text('notes'),
    // Datos cargados A MANO por el usuario cuando el scraping no pudo obtenerlos (NEEDS_MANUAL_INPUT).
    // Son PERSONALES a propósito: el producto es global y un precio falso o equivocado de un usuario
    // no debe cambiarle el semáforo a los demás. Solo se usan mientras el producto no tiene precio propio.
    manualTitle: varchar('manual_title', { length: 500 }),
    manualPrice: numeric('manual_price', { precision: 12, scale: 2 }),
    manualCurrency: varchar('manual_currency', { length: 3 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  },
  (t) => [
    check('chk_wishlist_manual_price_positive', sql`${t.manualPrice} IS NULL OR ${t.manualPrice} > 0`),
    index('idx_wishlist_user_status').on(t.userId, t.status),
    index('idx_wishlist_user_product').on(t.userId, t.productId),
    index('idx_wishlist_user_created').on(t.userId, t.createdAt),
    index('idx_wishlist_user_id').on(t.userId, t.id),
  ],
);

/**
 * Aportes virtuales a una META DE AHORRO ("Gasto evitado", ahorro asignado).
 * La suma de los aportes de una meta es su "saldo asignado", que alimenta el semáforo
 * de compra del ítem vinculado. Opcionalmente se enlaza con el registro financiero que
 * lo originó.
 * (Nombre de tabla conservado del TRD; ahora cuelga de savings_goals, no del ítem.)
 */
export const wishlistContributions = pgTable(
  'wishlist_contributions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    savingsGoalId: uuid('savings_goal_id')
      .notNull()
      .references(() => savingsGoals.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // SET NULL: si se borra el registro, el aporte se conserva sin vínculo.
    financialRecordId: uuid('financial_record_id').references(() => financialRecords.id, {
      onDelete: 'set null',
    }),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    contributionDate: timestamp('contribution_date', { withTimezone: true }).defaultNow(),
    notes: text('notes'),
  },
  (t) => [
    index('idx_contributions_goal').on(t.savingsGoalId),
    index('idx_contributions_user').on(t.userId),
    index('idx_contributions_user_date').on(t.userId, t.contributionDate),
    index('idx_contributions_user_id').on(t.userId, t.id),
    check('chk_contributions_amount_positive', sql`${t.amount} > 0`),
  ],
);

/**
 * Avisos de precio: es la bandeja de la app y, además, sirve para no repetir el mismo aviso todos los días (ver
 * `decidePriceAlert`). El correo sale aparte y solo si la persona lo quiere.
 * `price` está en la moneda del producto; `desired_price` es el que el usuario quería pagar en ese momento, en la suya.
 */
export const priceAlerts = pgTable(
  'price_alerts',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    wishlistItemId: uuid('wishlist_item_id')
      .notNull()
      .references(() => wishlistItems.id, { onDelete: 'cascade' }),
    kind: varchar('kind', { length: 10 }).$type<'DROP' | 'TARGET'>().notNull(),
    price: numeric('price', { precision: 12, scale: 2 }).notNull(),
    currency: varchar('currency', { length: 3 }).notNull(),
    desiredPrice: numeric('desired_price', { precision: 12, scale: 2 }),
    // Precio cuando guardó el deseo, para decir cuánto bajó aunque después cambie.
    savedPrice: numeric('saved_price', { precision: 12, scale: 2 }),
    // null = todavía no lo vio en la app.
    readAt: timestamp('read_at', { withTimezone: true }),
    // Lo borró de la bandeja. La fila se conserva: sin ella, el mismo aviso saldría de nuevo en el próximo chequeo.
    dismissedAt: timestamp('dismissed_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_price_alerts_item_created').on(t.wishlistItemId, t.createdAt.desc()),
    index('idx_price_alerts_user_created').on(t.userId, t.createdAt.desc()),
  ],
);

export type PriceAlert = typeof priceAlerts.$inferSelect;
export type WishlistItem = typeof wishlistItems.$inferSelect;
export type NewWishlistItem = typeof wishlistItems.$inferInsert;
export type WishlistContribution = typeof wishlistContributions.$inferSelect;
export type NewWishlistContribution = typeof wishlistContributions.$inferInsert;

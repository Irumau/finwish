import {
  pgTable, uuid, text, varchar, numeric, boolean, date, timestamp, index, uniqueIndex, check, integer, jsonb,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { users } from './users';

export type RecordType = 'INCOME' | 'EXPENSE';
export type BucketType = 'FIXED' | 'VARIABLE' | 'SAVING';

export type RecurringFrequency = 'DAILY' | 'WEEKLY' | 'MONTHLY';

/**
 * Movimientos que se repiten (alquiler, sueldo, suscripciones). El worker anota uno en `financial_records` cada vez que
 * llega `next_date`. `start_date` es el día de referencia: un alquiler del 31 sigue siendo del 31 aunque febrero lo adelante.
 * El monto se guarda en su moneda original; se convierte con la tasa del día en que se anota.
 */
export const recurringRecords = pgTable(
  'recurring_records',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    type: varchar('type', { length: 10 }).$type<RecordType>().notNull(),
    bucketType: varchar('bucket_type', { length: 20 }).$type<'FIXED' | 'VARIABLE'>().notNull(),
    category: varchar('category', { length: 50 }).notNull(),
    description: text('description'),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(),
    currency: varchar('currency', { length: 3 }).notNull(),
    frequency: varchar('frequency', { length: 10 }).$type<RecurringFrequency>().notNull(),
    startDate: date('start_date').notNull(),
    nextDate: date('next_date').notNull(),
    // Los días se cortan en la hora de la persona, y el worker no tiene otra forma de saberla.
    timeZone: varchar('time_zone', { length: 64 }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index('idx_recurring_records_user_next').on(t.userId, t.nextDate),
    index('idx_recurring_records_next').on(t.nextDate),
    check('chk_recurring_records_amount_positive', sql`${t.amount} > 0`),
  ],
);

/**
 * Registros financieros: ingresos y gastos que el usuario anota a mano (informativos,
 * no mueven dinero real). Guarda el monto original Y el convertido a la moneda base,
 * junto con la tasa usada ("historial congelado"): si la tasa cambia mañana,
 * los registros viejos no se alteran.
 */
export const financialRecords = pgTable(
  'financial_records',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    // user_id: cada fila pertenece a un usuario. Si se borra el usuario, se borran sus filas.
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    amount: numeric('amount', { precision: 12, scale: 2 }).notNull(), // en moneda base
    originalAmount: numeric('original_amount', { precision: 12, scale: 2 }).notNull(),
    originalCurrency: varchar('original_currency', { length: 3 }).notNull(),
    exchangeRateUsed: numeric('exchange_rate_used', { precision: 16, scale: 6 })
      .notNull()
      .default('1.000000'),
    type: varchar('type', { length: 10 }).$type<RecordType>().notNull(),
    bucketType: varchar('bucket_type', { length: 20 })
      .$type<BucketType>()
      .notNull()
      .default('VARIABLE'),
    category: varchar('category', { length: 50 }).notNull(),
    description: text('description'),
    transactionDate: timestamp('transaction_date', { withTimezone: true }).notNull(),
    // De qué movimiento que se repite viene, y para qué día. SET NULL: al dejar de repetirse, lo ya anotado queda.
    recurringId: uuid('recurring_id').references(() => recurringRecords.id, { onDelete: 'set null' }),
    occurrenceDate: date('occurrence_date'),
    // Lo anotó el worker, no la persona: no suma a la racha.
    isAutomatic: boolean('is_automatic').notNull().default(false),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  },
  (t) => [
    index('idx_financial_records_user_date').on(t.userId, t.transactionDate.desc()),
    // Índices que el TRD marca como obligatorios para tablas con user_id.
    index('idx_financial_records_user_created').on(t.userId, t.createdAt),
    index('idx_financial_records_user_id').on(t.userId, t.id),
    // Cada repetición se anota una sola vez, aunque el worker se corte o corra dos veces.
    uniqueIndex('uq_financial_records_occurrence').on(t.recurringId, t.occurrenceDate),
    // Regla del TRD: el monto es siempre mayor a 0 (el signo lo da `type`).
    check('chk_financial_records_amount_positive', sql`${t.amount} > 0`),
  ],
);

/**
 * Topes por categoría (modo Detallado). Se repiten cada mes desde `period_start` (día 1) hasta `period_end` (último día
 * de un mes), o sin fin si es null. Cambiar un tope cierra la fila y abre otra desde el mes en curso, para no alterar lo
 * que sobró antes. `isSoftLimit` = tope blando: superarlo no bloquea nada. `rolloverUnused` = arrastrar sobrante.
 */
export const budgets = pgTable(
  'budgets',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    category: varchar('category', { length: 50 }).notNull(),
    limitAmount: numeric('limit_amount', { precision: 12, scale: 2 }).notNull(),
    isSoftLimit: boolean('is_soft_limit').notNull().default(true),
    rolloverUnused: boolean('rollover_unused').notNull().default(false),
    periodStart: date('period_start').notNull(),
    periodEnd: date('period_end'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
  },
  (t) => [
    index('idx_budgets_user_period').on(t.userId, t.periodStart, t.periodEnd),
    index('idx_budgets_user_created').on(t.userId, t.createdAt),
    index('idx_budgets_user_id').on(t.userId, t.id),
  ],
);

/** Cómo se organiza cada persona. Sin fila = modo Ligero (`DEFAULT_BUDGET_SETTINGS`). */
export const budgetSettings = pgTable(
  'budget_settings',
  {
    userId: uuid('user_id')
      .primaryKey()
      .references(() => users.id, { onDelete: 'cascade' }),
    mode: varchar('mode', { length: 10 }).$type<'LIGHT' | 'GUIDED' | 'DETAILED'>().notNull().default('LIGHT'),
    // Modo Guía: el ahorro es lo que falta para 100.
    needsPercent: integer('needs_percent').notNull().default(50),
    wantsPercent: integer('wants_percent').notNull().default(30),
    // Solo las categorías que la persona cambió de grupo: { "salidas": "NEED" }
    groups: jsonb('groups').$type<Record<string, 'NEED' | 'WANT'>>().notNull().default({}),
  },
  (t) => [
    check(
      'chk_budget_settings_percents',
      sql`${t.needsPercent} >= 0 and ${t.wantsPercent} >= 0 and ${t.needsPercent} + ${t.wantsPercent} <= 100`,
    ),
  ],
);

export type FinancialRecord = typeof financialRecords.$inferSelect;
export type NewFinancialRecord = typeof financialRecords.$inferInsert;
export type RecurringRecord = typeof recurringRecords.$inferSelect;
export type Budget = typeof budgets.$inferSelect;
export type NewBudget = typeof budgets.$inferInsert;

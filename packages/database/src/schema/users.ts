import { pgTable, uuid, varchar, timestamp, boolean, index } from 'drizzle-orm/pg-core';

/**
 * Tabla `users`: una fila por cuenta. Es la raíz del aislamiento multi-tenant:
 * casi todas las demás tablas apuntan aquí con `user_id`.
 */
export const users = pgTable(
  'users',
  {
    // uuid con valor aleatorio generado por PostgreSQL (gen_random_uuid()).
    id: uuid('id').primaryKey().defaultRandom(),
    email: varchar('email', { length: 255 }).notNull().unique(),
    // null = cuenta creada con Google, sin contraseña propia (puede crear una con "Olvidé mi contraseña").
    passwordHash: varchar('password_hash', { length: 255 }),
    // Identificador estable de la cuenta de Google (claim `sub`). No cambia aunque cambie el correo de Google.
    googleSub: varchar('google_sub', { length: 64 }).unique(),
    firstName: varchar('first_name', { length: 100 }).notNull(),
    lastName: varchar('last_name', { length: 100 }).notNull(),
    // Moneda base (ISO 4217) y país (ISO 3166): definen conversiones y tiendas prioritarias.
    currencyCode: varchar('currency_code', { length: 3 }).notNull().default('USD'),
    countryCode: varchar('country_code', { length: 2 }).notNull().default('US'),
    // null = país y moneda son los de fábrica: la app se los pregunta antes de dejar cargar montos (cuentas de Google).
    regionConfirmedAt: timestamp('region_confirmed_at', { withTimezone: true }),
    // null = el correo todavía no se verificó con el código. Sin verificar no se puede iniciar sesión.
    emailVerifiedAt: timestamp('email_verified_at', { withTimezone: true }),
    // Avisos de baja de precio por correo. Se apagan desde el perfil.
    priceAlertsEmail: boolean('price_alerts_email').notNull().default(true),
    // Foto de perfil en Cloudinary (null = sin foto). El id es al azar y sirve para borrarla; no sale de la API.
    avatarUrl: varchar('avatar_url', { length: 500 }),
    avatarPublicId: varchar('avatar_public_id', { length: 120 }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow(),
  },
  (t) => [index('idx_users_email').on(t.email)],
);

export type User = typeof users.$inferSelect; // lo que devuelve un SELECT
export type NewUser = typeof users.$inferInsert; // lo que se necesita para un INSERT

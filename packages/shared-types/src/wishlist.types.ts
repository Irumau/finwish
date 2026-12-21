import { z } from "zod";
import { amountField } from "./common.types";
import { currencyField } from "./auth.types";

//mantener sincronizados con los valores de la base de datos (enum)
export const SAVINGS_GOAL_STATUSES = [
  "ACTIVE",
  "COMPLETED",
  "ARCHIVED",
] as const;
export const WISHLIST_PRIORITIES = ["LOW", "MEDIUM", "HIGH"] as const;
//mantener sincronizados con WishlistStatus en packages/database/src/schema/wishlist.ts
export const WISHLIST_STATUSES = ["SAVING", "PURCHASED", "ARCHIVED"] as const;
const nameField = z.string().trim().min(1).max(120);
const targetDateField = z.iso.date();

const limitField = z.coerce.number().int().min(1).max(100).default(50);
const offsetField=  z.coerce.number().int().min(0).default(0);

const savingsGoalBaseSchema = z.object({
  name: nameField,
  targetAmount: amountField,
  targetDate: targetDateField,
  status: z.enum(SAVINGS_GOAL_STATUSES),
});

export const createSavingsGoalSchema = savingsGoalBaseSchema
  .omit({ status: true })
  .extend({ targetDate: targetDateField.optional() });

export const updateSavingsGoalSchema = savingsGoalBaseSchema
  .extend({ targetDate: targetDateField.nullable() })
  .partial()
  .refine((d) => Object.keys(d).length > 0, {
    error: "Debes enviar al menos un campo para actualizar",
  });

export const createContributionSchema = z.object({
  amount: amountField,
  contributionDate: z.iso.datetime({ offset: true }).optional(), // si falta, lo pone la DB (now)
  financialRecordId: z.uuid().optional(),
  notes: z.string().trim().max(500).optional(),
});

export const updateContributionSchema = z
  .object({
    amount: amountField,
    contributionDate: z.iso.datetime({ offset: true }),
    financialRecordId: z.uuid().nullable(), // null = desvincular del registro
    notes: z.string().trim().max(500).nullable(), // null = borrar la nota
  })
  .partial()
  .refine((d) => Object.keys(d).length > 0, {
    error: "Debes enviar al menos un campo para actualizar",
  });

export const contributionParamsSchema = z.object({
  id: z.uuid(),
  contributionId: z.uuid(),
});

export const listContributionsQuerySchema = z.object({
  limit: limitField,
  offset: offsetField
});

// El usuario solo pega el enlace: título, imagen y precio los obtiene el scraper (TRD 2.5).
export const createWishlistItemSchema = z.object({
  url: z.url({ protocol: /^https?$/ }).max(2048),
  desiredPrice: amountField.optional(),
  priority: z.enum(WISHLIST_PRIORITIES).default("MEDIUM"),
  targetDate: targetDateField.optional(),
  notes: z.string().trim().max(1000).optional(),
  savingsGoalId: z.uuid().optional(),
});

/**
 * Quedarse con una oferta de la hoja de alternativas. El cliente solo dice CUÁL (la URL de la oferta):
 * título, precio, tienda e imagen los toma el servidor de la oferta guardada, nunca del cliente
 * (el producto es global y un dato falso se lo mostraría a todos).
 * - add: agrega la oferta como un deseo nuevo.
 * - replace: la agrega y quita el deseo desde el que se miraron las ofertas, conservando su meta de ahorro.
 */
export const ADOPT_OFFER_MODES = ["add", "replace"] as const;
export const adoptOfferSchema = z.object({
  url: z.string().max(2048),
  mode: z.enum(ADOPT_OFFER_MODES),
  /** Solo con `replace`: poner como objetivo de la meta el precio de la oferta (convertido a la moneda del usuario). */
  adjustGoalTarget: z.boolean().optional(),
});

export const listWishlistItemsQuerySchema = z.object({
  status: z.enum(WISHLIST_STATUSES).optional(),
  limit: limitField,
  offset: offsetField
});

// Del producto (url, título, precio) no se edita: es global y lo mantiene el worker.
export const updateWishlistItemSchema = z
  .object({
    priority: z.enum(WISHLIST_PRIORITIES),
    status: z.enum(WISHLIST_STATUSES),
    desiredPrice: amountField.nullable(), // null = quitar el precio deseado
    targetDate: targetDateField.nullable(),
    notes: z.string().trim().max(1000).nullable(),
    savingsGoalId: z.uuid().nullable(), // null = desvincular la meta
  })
  .partial()
  .refine((d) => Object.keys(d).length > 0, {
    error: "Debes enviar al menos un campo para actualizar",
  });

// Datos que el usuario carga a mano cuando el scraper no pudo leer el producto (NEEDS_MANUAL_INPUT).
// El precio y la moneda son obligatorios (sin ellos no hay semáforo); el título es opcional.
export const manualProductDataSchema = z.object({
  title: z.string().trim().min(1).max(500).optional(),
  price: amountField,
  currency: currencyField,
});

export type CreateSavingsGoalInput = z.infer<typeof createSavingsGoalSchema>;
export type UpdateSavingsGoalInput = z.infer<typeof updateSavingsGoalSchema>;

export type CreateContributionInput = z.infer<typeof createContributionSchema>;
export type UpdateContributionInput = z.infer<typeof updateContributionSchema>;


export type AdoptOfferInput = z.infer<typeof adoptOfferSchema>;
export type CreateWishlistItemSchema = z.infer<typeof createWishlistItemSchema>;
export type UpdateWishlistItemInput = z.infer<typeof updateWishlistItemSchema>;
export type ManualProductDataInput = z.infer<typeof manualProductDataSchema>;

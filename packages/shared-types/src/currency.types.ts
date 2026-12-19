import { z } from "zod";
import { currencyField } from "./auth.types";

// Query de GET /currency/convert?amount=100&from=USD&to=ARS
// z.coerce porque los query params llegan como texto.
export const convertQuerySchema = z.object({
  amount: z.coerce.number().positive().max(9999999999.99),
  from: currencyField,
  to: currencyField,
});

export type ConvertQuery = z.infer<typeof convertQuerySchema>;

/** Respuesta de GET /currency/rates: cuántas unidades de cada moneda equivalen a 1 USD. */
export const ratesResponseSchema = z.object({
  base: z.literal("USD"),
  rates: z.record(z.string(), z.number()),
  updatedAt: z.string(),
  /** true = el proveedor falló y se usan las últimas tasas buenas guardadas. */
  stale: z.boolean(),
  /** Atribución exigida por el proveedor de tasas. */
  source: z.string(),
});
export type RatesResponse = z.infer<typeof ratesResponseSchema>;

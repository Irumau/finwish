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

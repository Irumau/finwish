import type { FastifyInstance } from "fastify";
import { convertQuerySchema } from "@finwish/shared-types";
import { authenticate } from "../auth/authenticate";
import { fromCents } from "../../lib/money";
import { convertCents, getRates, rateBetween } from "./currency.service";

const SOURCE = "https://www.exchangerate-api.com"; // atribución exigida por el proveedor
const NO_RATES = { message: "No hay tasas de cambio disponibles por ahora" };

export default async function currencyRoutes(app: FastifyInstance) {
  app.get(
    "/currency/rates",
    { preHandler: authenticate },
    async (_request, reply) => {
      try {
        const { base, rates, fetchedAt, stale } = await getRates();
        return reply.send({
          base,
          rates,
          updatedAt: fetchedAt,
          stale,
          source: SOURCE,
        });
      } catch {
        return reply.code(503).send(NO_RATES);
      }
    },
  );

  app.get(
    "/currency/convert",
    { preHandler: authenticate },
    async (request, reply) => {
      const result = convertQuerySchema.safeParse(request.query);
      if (!result.success) {
        return reply.code(400).send({ details: result.error.issues });
      }
      const { amount, from, to } = result.data;

      let snapshot;
      try {
        snapshot = await getRates();
      } catch {
        return reply.code(503).send(NO_RATES);
      }

      const cents = Math.round(amount * 100);
      const converted = convertCents(cents, from, to, snapshot);
      const rate = rateBetween(from, to, snapshot);
      if (converted === null || rate === null) {
        return reply.code(400).send({ message: "Moneda no soportada" });
      }

      return reply.send({
        amount: fromCents(cents),
        from,
        to,
        rate,
        result: fromCents(converted),
        updatedAt: snapshot.fetchedAt,
        stale: snapshot.stale,
        source: SOURCE,
      });
    },
  );
}

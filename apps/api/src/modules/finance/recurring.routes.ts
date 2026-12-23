import type { FastifyInstance } from "fastify";
import { and, asc, eq } from "drizzle-orm";
import { db, financialRecords, recurringRecords, users } from "@finwish/database";
import {
  createRecurringSchema,
  dayRange,
  idParamSchema,
  nextOccurrence,
  todayIn,
  updateRecurringSchema,
} from "@finwish/shared-types";
import { fromCents } from "../../lib/money";
import { authenticate } from "../auth/authenticate";
import { convertToBase } from "../currency/currency.service";
import { toPublicRecord, toPublicRecurring } from "./finance.mapper";

const NOON = 12 * 3_600_000;

/** Movimientos que se repiten. Los que van venciendo los anota el worker (`recurring-records`). */
export default async function recurringRoutes(app: FastifyInstance) {
  app.get("/finance/recurring", { preHandler: authenticate }, async (request, reply) => {
    const items = await db
      .select()
      .from(recurringRecords)
      .where(eq(recurringRecords.userId, request.user.sub))
      .orderBy(asc(recurringRecords.nextDate), asc(recurringRecords.createdAt));
    return reply.send({ items: items.map(toPublicRecurring) });
  });

  app.post("/finance/recurring", { preHandler: authenticate }, async (request, reply) => {
    const result = createRecurringSchema.safeParse(request.body);
    if (!result.success) return reply.code(400).send({ details: result.error.issues });
    const { amount, currency: requested, startDate, timeZone, frequency, bucketType, ...rest } = result.data;
    const userId = request.user.sub;

    const [user] = await db.select({ currencyCode: users.currencyCode }).from(users).where(eq(users.id, userId));
    if (!user) return reply.code(404).send({ message: "Usuario no encontrado" });

    const currency = requested ?? user.currencyCode;
    const cents = Math.round(amount * 100);
    const conversion = await convertToBase(cents, currency, user.currencyCode);
    if (!conversion) return reply.code(503).send({ message: "No hay tasas de cambio disponibles para convertir" });
    if (conversion.baseCents <= 0) return reply.code(400).send({ message: "El monto convertido es demasiado pequeño" });

    const today = todayIn(timeZone);
    const startsNow = startDate <= today;
    const bucket = bucketType === "FIXED" ? "FIXED" : "VARIABLE";

    const created = await db.transaction(async (tx) => {
      const [recurring] = await tx
        .insert(recurringRecords)
        .values({
          ...rest,
          userId,
          bucketType: bucket,
          amount: fromCents(cents),
          currency,
          frequency,
          startDate,
          // Las repeticiones que ya pasaron no se inventan: solo se anota la fecha que la persona puso
          nextDate: startsNow ? nextOccurrence(startDate, frequency, today) : startDate,
          timeZone,
        })
        .returning();
      if (!recurring) throw new Error("No se pudo crear el movimiento que se repite");
      if (!startsNow) return { recurring, record: null };

      const [record] = await tx
        .insert(financialRecords)
        .values({
          ...rest,
          userId,
          bucketType: bucket,
          amount: fromCents(conversion.baseCents),
          originalAmount: fromCents(cents),
          originalCurrency: currency,
          exchangeRateUsed: conversion.rate.toFixed(6),
          transactionDate: startDate === today ? new Date() : new Date(dayRange(startDate, timeZone).start.getTime() + NOON),
          recurringId: recurring.id,
          occurrenceDate: startDate,
        })
        .returning();
      if (!record) throw new Error("No se pudo crear el registro");
      return { recurring, record };
    });

    return reply.code(201).send({
      recurring: toPublicRecurring(created.recurring),
      record: created.record ? toPublicRecord(created.record) : null,
    });
  });

  app.patch("/finance/recurring/:id", { preHandler: authenticate }, async (request, reply) => {
    const params = idParamSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ details: params.error.issues });
    const result = updateRecurringSchema.safeParse(request.body);
    if (!result.success) return reply.code(400).send({ details: result.error.issues });

    const mine = and(eq(recurringRecords.id, params.data.id), eq(recurringRecords.userId, request.user.sub));
    const { amount, bucketType, frequency, nextDate, ...rest } = result.data;

    const updated = await db.transaction(async (tx) => {
      // Con la fila tomada, el worker no puede adelantar la fecha mientras se edita
      const [existing] = await tx.select().from(recurringRecords).where(mine).for("update");
      if (!existing) return "missing" as const;
      if (nextDate !== undefined && nextDate <= todayIn(existing.timeZone)) return "past" as const;

      // Con otra frecuencia u otra fecha, se empieza a contar desde la próxima
      const restart = frequency !== undefined || nextDate !== undefined ? (nextDate ?? existing.nextDate) : null;
      const [row] = await tx
        .update(recurringRecords)
        .set({
          ...rest,
          ...(amount !== undefined && { amount: amount.toFixed(2) }),
          ...(bucketType !== undefined && { bucketType: bucketType === "FIXED" ? "FIXED" : "VARIABLE" }),
          ...(frequency !== undefined && { frequency }),
          ...(restart !== null && { startDate: restart, nextDate: restart }),
        })
        .where(mine)
        .returning();
      return row ?? ("missing" as const);
    });

    if (updated === "missing") return reply.code(404).send({ message: "Movimiento no encontrado" });
    if (updated === "past") return reply.code(400).send({ message: "La próxima fecha tiene que ser posterior a hoy" });
    return reply.send({ recurring: toPublicRecurring(updated) });
  });

  // Deja de repetirse. Lo ya anotado se conserva.
  app.delete("/finance/recurring/:id", { preHandler: authenticate }, async (request, reply) => {
    const params = idParamSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ details: params.error.issues });
    const deleted = await db
      .delete(recurringRecords)
      .where(and(eq(recurringRecords.id, params.data.id), eq(recurringRecords.userId, request.user.sub)))
      .returning({ id: recurringRecords.id });
    if (deleted.length === 0) return reply.code(404).send({ message: "Movimiento no encontrado" });
    return reply.code(204).send();
  });
}

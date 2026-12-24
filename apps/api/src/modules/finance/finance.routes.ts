import type { FastifyInstance } from "fastify";

import {
  db,
  financialRecords,
  users,
  wishlistContributions,
} from "@finwish/database";

import { authenticate } from "../auth/authenticate";

import {
  createRecordSchema,
  currentMonthRange,
  dayRange,
  todayIn,
  listRecordsQuerySchema,
  idParamSchema,
  updateRecordSchema,
  streakQuerySchema,
  summaryQuerySchema,
} from "@finwish/shared-types";
import { and, count, desc, eq, gte, isNull, lt, ne, sql, sum } from "drizzle-orm";
import { currentStreak, recentDays } from "../../lib/streak";
import { fromCents, toCents } from "../../lib/money";
import { convertToBase } from "../currency/currency.service";
import { toPublicRecord } from "./finance.mapper";
import { upcomingExpenseCents } from "./recurring.service";

export default async function financeRoutes(app: FastifyInstance) {
  app.post(
    "/finance/records",
    { preHandler: authenticate },
    async (request, reply) => {
      const result = createRecordSchema.safeParse(request.body);

      if (!result.success) {
        return reply.code(400).send({ details: result.error.issues });
      }

      const userId = request.user.sub;

      const [user] = await db
        .select({ currencyCode: users.currencyCode })
        .from(users)
        .where(eq(users.id, userId));
      if (!user) {
        return reply.code(404).send({ message: "Usuario no encontrado" });
      }

      const {
        amount,
        bucketType,
        category,
        transactionDate,
        type,
        description,
        currency,
      } = result.data;

      // Moneda en la que se anotó el monto y su conversión a la moneda base
      const originalCurrency = currency ?? user.currencyCode;
      const originalCents = Math.round(amount * 100);
      const conversion = await convertToBase(
        originalCents,
        originalCurrency,
        user.currencyCode,
      );
      if (!conversion) {
        return reply.code(503).send({
          message: "No hay tasas de cambio disponibles para convertir",
        });
      }
      if (conversion.baseCents <= 0) {
        return reply
          .code(400)
          .send({ message: "El monto convertido es demasiado pequeño" });
      }

      const [record] = await db
        .insert(financialRecords)
        .values({
          userId: userId,
          amount: fromCents(conversion.baseCents), // en moneda base
          originalAmount: fromCents(originalCents),
          originalCurrency,
          exchangeRateUsed: conversion.rate.toFixed(6), // tasa congelada
          type: type,
          bucketType: bucketType,
          category: category,
          description: description,
          transactionDate: new Date(transactionDate),
        })
        .returning();

      if (!record) throw new Error("No se pudo crear el registro");
      return reply.code(201).send({ record: toPublicRecord(record) });
    },
  );

  app.get(
    "/finance/records/:id",
    {
      preHandler: authenticate,
    },
    async (request, reply) => {
      const result = idParamSchema.safeParse(request.params);
      if (!result.success) {
        return reply
          .code(400)
          .send({ details: "Ocurrio un error con el id del objeto" });
      }

      const recordId = result.data.id;
      const userId = request.user.sub;

      const [record] = await db
        .select()
        .from(financialRecords)
        .where(
          and(
            eq(financialRecords.id, recordId),
            eq(financialRecords.userId, userId),
          ),
        )
        .limit(1);

      if (!record) {
        return reply.code(404).send({ message: "Registro no encontrado" });
      }

      return reply.code(200).send({ record: toPublicRecord(record) });
    },
  );

  app.get(
    "/finance/records",
    { preHandler: authenticate },
    async (request, reply) => {
      const result = listRecordsQuerySchema.safeParse(request.query);

      if (!result.success) {
        return reply.code(400).send({ details: result.error.issues });
      }

      const { limit, offset, category, from, to, timeZone, type } = result.data;
      const userId = request.user.sub;

      const where = and(
        eq(financialRecords.userId, userId), // siempre
        type ? eq(financialRecords.type, type) : undefined,
        category ? eq(financialRecords.category, category) : undefined,
        from ? gte(financialRecords.transactionDate, dayRange(from, timeZone).start) : undefined,
        to ? lt(financialRecords.transactionDate, dayRange(to, timeZone).endExclusive) : undefined,
      );

      const [items, [totalRow]] = await Promise.all([
        db
          .select()
          .from(financialRecords)
          .where(where)
          .orderBy(
            desc(financialRecords.transactionDate),
            desc(financialRecords.id),
          )
          .limit(limit)
          .offset(offset),
        db.select({ total: count() }).from(financialRecords).where(where),
      ]);

      return reply.send({
        items: items.map(toPublicRecord),
        total: totalRow?.total ?? 0,
        limit,
        offset,
      });
    },
  );

  app.patch(
    "/finance/records/:id",
    { preHandler: authenticate },
    async (request, reply) => {
      const result = updateRecordSchema.safeParse(request.body);

      if (!result.success) {
        return reply.code(400).send({ details: result.error.issues });
      }

      const idResult = idParamSchema.safeParse(request.params);

      if (!idResult.success) {
        return reply.code(400).send({ details: idResult.error.issues });
      }

      const recordId = idResult.data.id;
      const userId = request.user.sub;
      const { amount, currency, transactionDate, ...rest } = result.data;

      // 1. El registro debe ser del usuario
      const [existing] = await db
        .select()
        .from(financialRecords)
        .where(
          and(
            eq(financialRecords.id, recordId),
            eq(financialRecords.userId, userId),
          ),
        );
      if (!existing) {
        return reply.code(404).send({ message: "Registro no encontrado" });
      }

      // 2. Si cambia el monto o la moneda: se reconvierte y se congela la tasa de hoy.
      //    Si solo cambian categoría, fecha, etc., el monto y la tasa congelados no se tocan.
      let money:
        | {
            amount: string;
            originalAmount: string;
            originalCurrency: string;
            exchangeRateUsed: string;
          }
        | undefined;

      if (amount !== undefined || currency !== undefined) {
        const [user] = await db
          .select({ currencyCode: users.currencyCode })
          .from(users)
          .where(eq(users.id, userId));
        if (!user) {
          return reply.code(404).send({ message: "Usuario no encontrado" });
        }

        const originalCurrency = currency ?? existing.originalCurrency;
        const originalCents =
          amount !== undefined
            ? Math.round(amount * 100)
            : toCents(existing.originalAmount);

        const conversion = await convertToBase(
          originalCents,
          originalCurrency,
          user.currencyCode,
        );
        if (!conversion) {
          return reply.code(503).send({
            message: "No hay tasas de cambio disponibles para convertir",
          });
        }
        if (conversion.baseCents <= 0) {
          return reply
            .code(400)
            .send({ message: "El monto convertido es demasiado pequeño" });
        }

        money = {
          amount: fromCents(conversion.baseCents),
          originalAmount: fromCents(originalCents),
          originalCurrency,
          exchangeRateUsed: conversion.rate.toFixed(6),
        };
      }

      // 3. Actualizar
      const [updates] = await db
        .update(financialRecords)
        .set({
          ...rest,
          ...money,
          ...(transactionDate !== undefined && {
            transactionDate: new Date(transactionDate),
          }),
        })
        .where(
          and(
            eq(financialRecords.id, recordId),
            eq(financialRecords.userId, userId),
          ),
        )
        .returning();

      if (!updates) {
        return reply.code(404).send({ message: "Registro no encontrado" });
      }

      return reply.code(200).send({
        message: "Cambios realizados correctamente",
        record: toPublicRecord(updates),
      });
    },
  );

  app.delete(
    "/finance/records/:id",
    {
      preHandler: authenticate,
    },
    async (request, reply) => {
      const result = idParamSchema.safeParse(request.params);

      if (!result.success) {
        return reply.code(400).send({ details: result.error.issues });
      }

      const recordId = result.data.id;

      const userId = request.user.sub;

      const deleted = await db
        .delete(financialRecords)
        .where(
          and(
            eq(financialRecords.id, recordId),
            eq(financialRecords.userId, userId),
          ),
        )
        .returning({ id: financialRecords.id });

      if (deleted.length === 0) {
        return reply.code(404).send({ message: "Registro no encontrado" });
      }

      return reply.code(204).send();
    },
  );

  // Categorías ya usadas, para ofrecer primero las de siempre al anotar.
  app.get("/finance/categories", { preHandler: authenticate }, async (request, reply) => {
    const categories = await db
      .select({ type: financialRecords.type, category: financialRecords.category })
      .from(financialRecords)
      .where(and(eq(financialRecords.userId, request.user.sub), ne(financialRecords.bucketType, "SAVING")))
      .groupBy(financialRecords.type, financialRecords.category)
      .orderBy(desc(count()), financialRecords.category)
      .limit(40);
    return reply.send({ categories });
  });

  // Racha: cuenta el día en que se anotó (`created_at`), no la fecha del movimiento. Los aportes a metas también suman:
  // un "gasto evitado" es la forma de anotar un día sin gastos.
  app.get("/finance/streak", { preHandler: authenticate }, async (request, reply) => {
    const result = streakQuerySchema.safeParse(request.query);
    if (!result.success) return reply.code(400).send({ details: result.error.issues });
    const { timeZone } = result.data;
    const userId = request.user.sub;

    const { rows } = await db.execute<{ day: string }>(sql`
      select to_char(at at time zone ${timeZone}, 'YYYY-MM-DD') as day from (
        select ${financialRecords.createdAt} as at from ${financialRecords} where ${financialRecords.userId} = ${userId} and not ${financialRecords.isAutomatic}
        union all
        select ${wishlistContributions.contributionDate} from ${wishlistContributions} where ${wishlistContributions.userId} = ${userId}
      ) logged
      where at is not null
      group by 1`);
    const days = rows.map((row) => row.day);
    const today = todayIn(timeZone);
    return reply.send({ current: currentStreak(days, today), today, recentDays: recentDays(days, today) });
  });

  app.get(
    "/finance/summary",
    { preHandler: authenticate },
    async (request, reply) => {
      const result = summaryQuerySchema.safeParse(request.query);

      if (!result.success) {
        return reply.code(400).send({ details: result.error.issues });
      }

      const { timeZone } = result.data;
      const { from: defaultFrom, to: defaultTo } = currentMonthRange(new Date(), timeZone);
      const from = result.data.from ?? defaultFrom;
      const to = result.data.to ?? defaultTo;

      if (from > to) {
        return reply
          .code(400)
          .send({ message: "'from' no puede ser posterior a 'to'" });
      }

      const userId = request.user.sub;

      const [user] = await db
        .select({ currencyCode: users.currencyCode })
        .from(users)
        .where(eq(users.id, userId));
      if (!user) {
        return reply.code(404).send({ message: "Usuario no encontrado" });
      }

      const rows = await db
        .select({
          type: financialRecords.type,
          bucketType: financialRecords.bucketType,
          category: financialRecords.category,
          total: sum(financialRecords.amount),
        })
        .from(financialRecords)
        .where(
          and(
            eq(financialRecords.userId, userId),
            gte(financialRecords.transactionDate, dayRange(from, timeZone).start),
            lt(financialRecords.transactionDate, dayRange(to, timeZone).endExclusive),
          ),
        )
        .groupBy(financialRecords.type, financialRecords.bucketType, financialRecords.category);

    

      // Aportes a metas SIN registro vinculado: los vinculados ya cuentan
      // a través de su registro SAVING (así no se descuentan dos veces).
      const [looseContributions] = await db
        .select({ total: sum(wishlistContributions.amount) })
        .from(wishlistContributions)
        .where(
          and(
            eq(wishlistContributions.userId, userId),
            isNull(wishlistContributions.financialRecordId),
            gte(wishlistContributions.contributionDate, dayRange(from, timeZone).start),
            lt(
              wishlistContributions.contributionDate,
              dayRange(to, timeZone).endExclusive,
            ),
          ),
        );
      const savingFromContributions = toCents(looseContributions?.total ?? null);

      let income = 0;
      let fixed = 0;
      let variable = 0;
      let saving = 0;
      const byCategory = new Map<string, number>();

      for (const row of rows) {
        const cents = toCents(row.total);
        if (row.type === "EXPENSE" && row.bucketType !== "SAVING") {
          byCategory.set(row.category, (byCategory.get(row.category) ?? 0) + cents);
        }

        switch (row.type) {
          case "INCOME":
            income += cents;
            break;
          case "EXPENSE":
            switch (row.bucketType) {
              case "FIXED":
                fixed += cents;
                break;
              case "VARIABLE":
                variable += cents;
                break;
              case "SAVING":
                saving += cents;
                break;
            }
            break;
        }
      }
      const available =
        income - (fixed + variable + saving + savingFromContributions);
      const today = todayIn(timeZone);
      const upcoming = await upcomingExpenseCents(userId, user.currencyCode, from > today ? from : today, to);
      return reply.send({
        period: { from, to },
        currency: user.currencyCode,
        income: fromCents(income),
        expenses: { fixed: fromCents(fixed), variable: fromCents(variable) },
        saving: {
          fromRecords: fromCents(saving),
          fromContributions: fromCents(savingFromContributions),
          total: fromCents(saving + savingFromContributions),
        },
        byCategory: [...byCategory].sort((a, b) => b[1] - a[1]).map(([category, cents]) => ({ category, total: fromCents(cents) })),
        available: fromCents(available),
        upcomingExpenses: fromCents(upcoming),
      });
    },
  );
}

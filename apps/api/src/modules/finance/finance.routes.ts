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
  listRecordsQuerySchema,
  idParamSchema,
  updateRecordSchema,
  summaryQuerySchema,
} from "@finwish/shared-types";
import { and, count, desc, eq, gte, isNull, lt, lte, sum } from "drizzle-orm";
import { currentMonthRange, dayRange } from "../../lib/dates";
import { fromCents, toCents } from "../../lib/money";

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
      } = result.data;

      const [record] = await db
        .insert(financialRecords)
        .values({
          userId: userId,
          amount: amount.toFixed(2),
          originalAmount: amount.toFixed(2),
          originalCurrency: user.currencyCode,
          type: type,
          bucketType: bucketType,
          category: category,
          description: description,
          transactionDate: new Date(transactionDate),
        })
        .returning();

      if (!record) throw new Error("No se pudo crear el registro");
      return reply.code(201).send({ record });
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

      return reply.code(200).send({ record });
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

      const { limit, offset, category, from, to, type } = result.data;
      const userId = request.user.sub;

      // 2. `to` inclusivo: se filtra por "menor que el día siguiente"
      let toExclusive: Date | undefined;
      if (to) {
        toExclusive = new Date(`${to}T00:00:00Z`);
        toExclusive.setUTCDate(toExclusive.getUTCDate() + 1);
      }

      const where = and(
        eq(financialRecords.userId, userId), // siempre
        type ? eq(financialRecords.type, type) : undefined,
        category ? eq(financialRecords.category, category) : undefined,
        from
          ? gte(financialRecords.transactionDate, dayRange(from).start)
          : undefined,
        to
          ? lt(financialRecords.transactionDate, dayRange(to).endExclusive)
          : undefined, // usar zona horaria de usuario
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
        items,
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
      const { amount, transactionDate, ...rest } = result.data;

      const [updates] = await db
        .update(financialRecords)
        .set({
          ...rest,
          ...(amount !== undefined && {
            amount: amount.toFixed(2),
            originalAmount: amount.toFixed(2),
          }),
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
        return reply.code(400).send({ message: "Registro no encontrado" });
      }

      return reply.code(200).send({
        message: "Cambios realizados correctamente",
        record: updates,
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

  app.get(
    "/finance/summary",
    { preHandler: authenticate },
    async (request, reply) => {
      const result = summaryQuerySchema.safeParse(request.query);

      if (!result.success) {
        return reply.code(400).send({ details: result.error.issues });
      }

      const { from: defaultFrom, to: defaultTo } = currentMonthRange();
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
          total: sum(financialRecords.amount),
        })
        .from(financialRecords)
        .where(
          and(
            eq(financialRecords.userId, userId),
            gte(financialRecords.transactionDate, dayRange(from).start),
            lt(financialRecords.transactionDate, dayRange(to).endExclusive),
          ),
        )
        .groupBy(financialRecords.type, financialRecords.bucketType);

    

      // Aportes a metas SIN registro vinculado: los vinculados ya cuentan
      // a través de su registro SAVING (así no se descuentan dos veces).
      const [looseContributions] = await db
        .select({ total: sum(wishlistContributions.amount) })
        .from(wishlistContributions)
        .where(
          and(
            eq(wishlistContributions.userId, userId),
            isNull(wishlistContributions.financialRecordId),
            gte(wishlistContributions.contributionDate, dayRange(from).start),
            lt(
              wishlistContributions.contributionDate,
              dayRange(to).endExclusive,
            ),
          ),
        );
      const savingFromContributions = toCents(looseContributions?.total ?? null);

      let income = 0;
      let fixed = 0;
      let variable = 0;
      let saving = 0;

      for (const row of rows) {
        const cents = toCents(row.total);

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
        available: fromCents(available),
      });
    },
  );
}

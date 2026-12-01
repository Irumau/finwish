import type { FastifyInstance } from "fastify";

import { db, budgets, financialRecords } from "@finwish/database";

import { authenticate } from "../auth/authenticate";
import {
  createBudgetSchema,
  idParamSchema,
  listBudgetsQuerySchema,
  updateBudgetSchema,
} from "@finwish/shared-types";
import { and, desc, eq, gte, lt, lte, sum } from "drizzle-orm";
import { isCheckViolation, isExclusionViolation } from "../../lib/db-errors";
import { toBudgetWithProgress, toPublicBudget } from "./finance.mapper";
import { dayRange } from "../../lib/dates";
import { toCents } from "../../lib/money";

export default async function budgetRoutes(app: FastifyInstance) {
  app.post(
    "/finance/budgets",
    { preHandler: authenticate },
    async (request, reply) => {
      const result = createBudgetSchema.safeParse(request.body);

      if (!result.success) {
        return reply.code(400).send({ details: result.error.issues });
      }

      const {
        category,
        isSoftLimit,
        limitAmount,
        periodEnd,
        periodStart,
        rolloverUnused,
      } = result.data;
      const userId = request.user.sub;

      try {
        const [budget] = await db
          .insert(budgets)
          .values({
            userId: userId,
            category: category,
            isSoftLimit: isSoftLimit,
            limitAmount: limitAmount.toFixed(2),
            periodStart: periodStart,
            periodEnd: periodEnd,
            rolloverUnused: rolloverUnused,
          })
          .returning();

        if (!budget) throw new Error("No se pudo crear el presupuesto");

        const budgetResponse = toPublicBudget(budget);
        return reply.code(201).send({
          message: "Presupuesto creado exitosamente",
          budget: budgetResponse,
        });
      } catch (error) {
        if (isExclusionViolation(error)) {
          return reply.code(409).send({
            message:
              "Ya existe un presupuesto para esa categoría en ese período",
          });
        }
        throw error;
      }
    },
  );

  app.get(
    "/finance/budgets",
    {
      preHandler: authenticate,
    },
    async (request, reply) => {
      const resultQuery = listBudgetsQuerySchema.safeParse(request.query);
      if (!resultQuery.success) {
        return reply.code(400).send({ details: resultQuery.error.issues });
      }

      const date =
        resultQuery.data.date ?? new Date().toISOString().slice(0, 10);

      const { scope } = resultQuery.data;
      const userId = request.user.sub;

      const budgetList = await db
        .select()
        .from(budgets)
        .where(
          and(
            eq(budgets.userId, userId),
            scope === "active" ? lte(budgets.periodStart, date) : undefined,
            scope === "active" ? gte(budgets.periodEnd, date) : undefined,
          ),
        )
        .orderBy(desc(budgets.periodStart), budgets.category);

      const items = await Promise.all(
        budgetList.map(async (budget) => {
          const [row] = await db
            .select({ total: sum(financialRecords.amount) })
            .from(financialRecords)
            .where(
              and(
                eq(financialRecords.userId, userId),
                eq(financialRecords.type, "EXPENSE"),
                eq(financialRecords.category, budget.category),
                gte(
                  financialRecords.transactionDate,
                  dayRange(budget.periodStart).start,
                ),
                lt(
                  financialRecords.transactionDate,
                  dayRange(budget.periodEnd).endExclusive,
                ),
              ),
            );
          return toBudgetWithProgress(budget, toCents(row?.total ?? null));
        }),
      );

      return reply.send({ date, budgets: items });
    },
  );

  app.patch(
    "/finance/budgets/:id",
    {
      preHandler: authenticate,
    },
    async (request, reply) => {
      const result = updateBudgetSchema.safeParse(request.body);

      if (!result.success) {
        return reply.code(400).send({ details: result.error.issues });
      }

      const idResult = idParamSchema.safeParse(request.params);

      if (!idResult.success) {
        return reply.code(400).send({ details: idResult.error.issues });
      }

      const budgetId = idResult.data.id;

      const { limitAmount, ...rest } = result.data;

      try {
        const [updated] = await db
          .update(budgets)
          .set({
            ...rest,
            ...(limitAmount !== undefined && {
              limitAmount: limitAmount.toFixed(2),
            }),
          })
          .where(
            and(eq(budgets.id, budgetId), eq(budgets.userId, request.user.sub)),
          )
          .returning();

        if (!updated) {
          return reply.code(404).send({ message: "Presupuesto no encontrado" });
        }

        return reply.code(200).send({
          message: "Presupuesto actualizado correctamente",
          budget: toPublicBudget(updated),
        });
      } catch (error) {
        if (isExclusionViolation(error)) {
          return reply.code(409).send({
            message:
              "Ya existe un presupuesto para esa categoría en ese período",
          });
        }
        if (isCheckViolation(error)) {
          return reply.code(400).send({
            message: "La fecha de inicio no puede ser posterior a la de fin",
          });
        }
        throw error;
      }
    },
  );

  app.delete(
    "/finance/budgets/:id",
    {
      preHandler: authenticate,
    },
    async (request, reply) => {
      const idResult = idParamSchema.safeParse(request.params);

      if (!idResult.success) {
        return reply.code(400).send({ details: idResult.error.issues });
      }
      const budgetId = idResult.data.id;
      const userId = request.user.sub;
      const deletedCount = await db
        .delete(budgets)
        .where(and(eq(budgets.id, budgetId), eq(budgets.userId, userId)))
        .returning({ id: budgets.id });

      if (deletedCount.length === 0) {
        return reply.code(404).send({ message: "Presupuesto no encontrado" });
      }
      return reply.code(204).send();
    },
  );
}

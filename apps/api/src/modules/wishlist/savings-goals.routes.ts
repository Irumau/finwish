import type { FastifyInstance } from "fastify";
import {
  db,
  savingsGoals,
  wishlistItems,
  wishlistContributions,
  financialRecords,
} from "@finwish/database";
import { and, desc, eq, isNull, sum } from "drizzle-orm";
import { authenticate } from "../auth/authenticate";
import {
  createContributionSchema,
  contributionParamsSchema,
  createSavingsGoalSchema,
  idParamSchema,
  listContributionsQuerySchema,
  updateContributionSchema,
  updateSavingsGoalSchema,
} from "@finwish/shared-types";
import { toCents } from "../../lib/money";
import {
  toPublicContribution,
  toPublicSavingsGoal,
  toSavingsGoalWithProgress,
} from "./wishlist.mapper";

//utils --- to-do mover a un archivo aparte mas adelante
async function getSavedCents(goalId: string, userId: string) {
  const [row] = await db
    .select({ total: sum(wishlistContributions.amount) })
    .from(wishlistContributions)
    .where(
      and(
        eq(wishlistContributions.savingsGoalId, goalId),
        eq(wishlistContributions.userId, userId),
      ),
    );
  return toCents(row?.total ?? null);
}

export default async function savingGoalsRoutes(app: FastifyInstance) {
  app.get(
    "/wishlist/savings-goals",
    { preHandler: authenticate },
    async (request, reply) => {
      const userId = request.user.sub;

      const rows = await db
        .select({
          goal: savingsGoals,
          saved: sum(wishlistContributions.amount),
        })
        .from(savingsGoals)
        .leftJoin(
          wishlistContributions,
          eq(wishlistContributions.savingsGoalId, savingsGoals.id),
        )
        .where(eq(savingsGoals.userId, userId))
        .groupBy(savingsGoals.id)
        .orderBy(savingsGoals.createdAt);

      const goals = rows.map(({ goal, saved }) =>
        toSavingsGoalWithProgress(goal, toCents(saved)),
      );

      return reply.send({ goals });
    },
  );

  // Metas que no financian ningún deseo (quedan así al borrar el deseo). Se pueden vincular a otro.
  app.get(
    "/wishlist/savings-goals/available",
    { preHandler: authenticate },
    async (request, reply) => {
      const userId = request.user.sub;

      const rows = await db
        .select({
          goal: savingsGoals,
          saved: sum(wishlistContributions.amount),
        })
        .from(savingsGoals)
        .leftJoin(wishlistItems, eq(wishlistItems.savingsGoalId, savingsGoals.id))
        .leftJoin(
          wishlistContributions,
          eq(wishlistContributions.savingsGoalId, savingsGoals.id),
        )
        .where(
          and(
            eq(savingsGoals.userId, userId),
            isNull(wishlistItems.id),
            // COMPLETED = su deseo ya se compró: ese ahorro ya se usó y no se ofrece para otro
            eq(savingsGoals.status, "ACTIVE"),
          ),
        )
        .groupBy(savingsGoals.id)
        .orderBy(desc(savingsGoals.createdAt));

      const goals = rows.map(({ goal, saved }) =>
        toSavingsGoalWithProgress(goal, toCents(saved)),
      );

      return reply.send({ goals });
    },
  );

  app.post(
    "/wishlist/savings-goals",
    { preHandler: authenticate },
    async (request, reply) => {
      const result = createSavingsGoalSchema.safeParse(request.body);

      if (!result.success) {
        return reply.code(400).send({ details: result.error.issues });
      }

      const userId = request.user.sub;
      const { name, targetAmount, targetDate } = result.data;

      const [goal] = await db
        .insert(savingsGoals)
        .values({
          userId: userId,
          name: name,
          targetAmount: targetAmount.toFixed(2),
          targetDate: targetDate,
        })
        .returning();

      if (!goal) {
        return reply
          .code(500)
          .send({ message: "No se pudo crear la meta de ahorro" });
      }

      return reply.code(201).send({
        message: "Meta de ahorro creada exitosamente",
        goal: toPublicSavingsGoal(goal),
      });
    },
  );

  app.patch(
    "/wishlist/savings-goals/:id",
    { preHandler: authenticate },
    async (request, reply) => {
      const result = updateSavingsGoalSchema.safeParse(request.body);

      if (!result.success) {
        return reply.code(400).send({ details: result.error.issues });
      }

      const resultId = idParamSchema.safeParse(request.params);
      if (!resultId.success) {
        return reply.code(400).send({ details: resultId.error.issues });
      }

      const userId = request.user.sub;

      const savingGoalId = resultId.data.id;

      const { targetAmount, ...rest } = result.data;

      const [goal] = await db
        .update(savingsGoals)
        .set({
          ...rest,
          ...(targetAmount !== undefined && {
            targetAmount: targetAmount.toFixed(2),
          }),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(savingsGoals.id, savingGoalId),
            eq(savingsGoals.userId, userId),
          ),
        )
        .returning();

      if (!goal) {
        return reply
          .code(404)
          .send({ message: "Meta de ahorro no encontrada" });
      }

      const savedCents = await getSavedCents(goal.id, userId);

      return reply.send({
        goal: toSavingsGoalWithProgress(goal, savedCents),
      });
    },
  );

  app.delete(
    "/wishlist/savings-goals/:id",
    {
      preHandler: authenticate,
    },
    async (request, reply) => {
      const resultId = idParamSchema.safeParse(request.params);

      if (!resultId.success) {
        return reply.code(400).send({ details: resultId.error.issues });
      }

      const goalId = resultId.data.id;

      const userId = request.user.sub;
      const deleted = await db
        .delete(savingsGoals)
        .where(
          and(eq(savingsGoals.id, goalId), eq(savingsGoals.userId, userId)),
        )
        .returning({ id: savingsGoals.id });

      if (deleted.length === 0) {
        return reply
          .code(404)
          .send({ message: "Meta de ahorro no encontrada" });
      }

      return reply.code(204).send();
    },
  );

  app.get(
    "/wishlist/savings-goals/:id/contributions",
    { preHandler: authenticate },
    async (request, reply) => {
      const resultQuery = listContributionsQuerySchema.safeParse(request.query);

      if (!resultQuery.success) {
        return reply.code(400).send({ details: resultQuery.error.issues });
      }

      const { limit, offset } = resultQuery.data;

      const resultIdMeta = idParamSchema.safeParse(request.params);
      if (!resultIdMeta.success) {
        return reply.code(400).send({ details: resultIdMeta.error.issues });
      }

      const savingGoalsId = resultIdMeta.data.id;
      const userId = request.user.sub;

      const [goal] = await db
        .select({ id: savingsGoals.id })
        .from(savingsGoals)
        .where(
          and(
            eq(savingsGoals.userId, userId),
            eq(savingsGoals.id, savingGoalsId),
          ),
        );
      if (!goal) {
        return reply
          .code(404)
          .send({ message: "Meta de ahorro no encontrada" });
      }

      const contributions = await db
        .select()
        .from(wishlistContributions)
        .where(
          and(
            eq(wishlistContributions.savingsGoalId, savingGoalsId),
            eq(wishlistContributions.userId, userId),
          ),
        )
        .orderBy(desc(wishlistContributions.contributionDate))
        .limit(limit)
        .offset(offset);

      return reply.code(200).send({
        contributions: contributions.map(toPublicContribution),
        limit: limit,
        offset: offset,
      });
    },
  );

  app.post(
    "/wishlist/savings-goals/:id/contributions",
    {
      preHandler: authenticate,
    },
    async (request, reply) => {
      const result = createContributionSchema.safeParse(request.body);

      if (!result.success) {
        return reply.code(400).send({ details: result.error.issues });
      }
      const resultIdMeta = idParamSchema.safeParse(request.params);
      if (!resultIdMeta.success) {
        return reply.code(400).send({ details: resultIdMeta.error.issues });
      }

      const savingGoalsId = resultIdMeta.data.id;
      const userId = request.user.sub;

      const { amount, ...rest } = result.data;

      const [goal] = await db
        .select()
        .from(savingsGoals)
        .where(
          and(
            eq(savingsGoals.userId, userId),
            eq(savingsGoals.id, savingGoalsId),
          ),
        );
      if (!goal) {
        return reply
          .code(404)
          .send({ message: "Meta de ahorro no encontrada" });
      }

      if (goal.status !== "ACTIVE") {
        return reply.code(409).send({ message: "La meta no está activa" });
      }

      if (rest.financialRecordId) {
        const [record] = await db
          .select({
            id: financialRecords.id,
            bucketType: financialRecords.bucketType,
          })
          .from(financialRecords)
          .where(
            and(
              eq(financialRecords.id, rest.financialRecordId),
              eq(financialRecords.userId, userId),
            ),
          );
        if (!record) {
          return reply
            .code(404)
            .send({ message: "Registro financiero no encontrado" });
        }
        if (record.bucketType !== "SAVING") {
          return reply.code(400).send({
            message: "El registro vinculado debe ser de tipo ahorro (SAVING)",
          });
        }
      }

      const [contribution] = await db
        .insert(wishlistContributions)
        .values({
          savingsGoalId: goal.id,
          userId,
          amount: amount.toFixed(2),
          financialRecordId: rest.financialRecordId,
          notes: rest.notes,
          contributionDate: rest.contributionDate
            ? new Date(rest.contributionDate)
            : undefined,
        })
        .returning();

      if (!contribution) throw new Error("No se pudo registrar el aporte");

      // 4. Progreso actualizado de la meta
      const savedCents = await getSavedCents(goal.id, userId);

      return reply.code(201).send({
        message: "Aporte registrado exitosamente",
        contribution: toPublicContribution(contribution),
        goal: toSavingsGoalWithProgress(goal, savedCents),
      });
    },
  );

  app.patch(
    "/wishlist/savings-goals/:id/contributions/:contributionId",
    { preHandler: authenticate },
    async (request, reply) => {
      const resultParams = contributionParamsSchema.safeParse(request.params);
      if (!resultParams.success) {
        return reply.code(400).send({ details: resultParams.error.issues });
      }

      const result = updateContributionSchema.safeParse(request.body);
      if (!result.success) {
        return reply.code(400).send({ details: result.error.issues });
      }

      const { id: savingGoalId, contributionId } = resultParams.data;
      const userId = request.user.sub;
      const { amount, contributionDate, ...rest } = result.data;

      // 1. La meta debe ser del usuario
      const [goal] = await db
        .select()
        .from(savingsGoals)
        .where(
          and(
            eq(savingsGoals.id, savingGoalId),
            eq(savingsGoals.userId, userId),
          ),
        );
      if (!goal) {
        return reply
          .code(404)
          .send({ message: "Meta de ahorro no encontrada" });
      }

      // 2. Si vincula un registro financiero (no null), debe ser del usuario
      if (rest.financialRecordId) {
        const [record] = await db
          .select({
            id: financialRecords.id,
            bucketType: financialRecords.bucketType,
          })
          .from(financialRecords)
          .where(
            and(
              eq(financialRecords.id, rest.financialRecordId),
              eq(financialRecords.userId, userId),
            ),
          );
        if (!record) {
          return reply
            .code(404)
            .send({ message: "Registro financiero no encontrado" });
        }
        if (record.bucketType !== "SAVING") {
          return reply.code(400).send({
            message: "El registro vinculado debe ser de tipo ahorro (SAVING)",
          });
        }
      }

      // 3. Actualizar (los tres filtros: aporte, meta y usuario)
      const [contribution] = await db
        .update(wishlistContributions)
        .set({
          ...rest, // notes, financialRecordId (null limpia el campo)
          ...(amount !== undefined && { amount: amount.toFixed(2) }),
          ...(contributionDate !== undefined && {
            contributionDate: new Date(contributionDate),
          }),
        })
        .where(
          and(
            eq(wishlistContributions.id, contributionId),
            eq(wishlistContributions.savingsGoalId, savingGoalId),
            eq(wishlistContributions.userId, userId),
          ),
        )
        .returning();

      if (!contribution) {
        return reply.code(404).send({ message: "Aporte no encontrado" });
      }

      // 4. Progreso actualizado (el monto pudo cambiar)
      const savedCents = await getSavedCents(goal.id, userId);

      return reply.send({
        contribution: toPublicContribution(contribution),
        goal: toSavingsGoalWithProgress(goal, savedCents),
      });
    },
  );

  app.delete(
    "/wishlist/savings-goals/:id/contributions/:contributionId",
    {
      preHandler: authenticate,
    },
    async (request, reply) => {
      const resultParams = contributionParamsSchema.safeParse(request.params);
      if (!resultParams.success) {
        return reply.code(400).send({ details: resultParams.error.issues });
      }
      const { id: savingGoalId, contributionId } = resultParams.data;

      const userId = request.user.sub;

      const deleted = await db
        .delete(wishlistContributions)
        .where(
          and(
            eq(wishlistContributions.id, contributionId),
            eq(wishlistContributions.savingsGoalId, savingGoalId),
            eq(wishlistContributions.userId, userId),
          ),
        )
        .returning({ id: wishlistContributions.id });

      if (deleted.length === 0) {
        return reply.code(404).send({ message: "Aporte no encontrado" });
      }

      return reply.code(204).send();
    },
  );
}

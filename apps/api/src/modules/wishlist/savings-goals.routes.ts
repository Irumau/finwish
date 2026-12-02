import type { FastifyInstance } from "fastify";
import {
  db,
  users,
  savingsGoals,
  wishlistContributions,
} from "@finwish/database";
import { and, eq, sum } from "drizzle-orm";
import { authenticate } from "../auth/authenticate";
import {
  createSavingsGoalSchema,
  idParamSchema,
  updateSavingsGoalSchema,
} from "@finwish/shared-types";
import { toCents } from "../../lib/money";
import {
  toPublicSavingsGoal,
  toSavingsGoalWithProgress,
} from "./wishlist.mapper";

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

      return reply.send({ goal: toPublicSavingsGoal(goal) });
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
}

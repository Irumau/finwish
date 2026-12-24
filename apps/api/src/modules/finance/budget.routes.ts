import type { FastifyInstance } from "fastify";
import { and, eq, gte, isNull, lt, ne, or, sql, sum } from "drizzle-orm";
import { budgets, budgetSettings, db, financialRecords } from "@finwish/database";
import {
  budgetTimeZoneSchema,
  carriedInto,
  createBudgetSchema,
  currentMonthRange,
  dayRange,
  DEFAULT_BUDGET_SETTINGS,
  idParamSchema,
  updateBudgetSchema,
  updateBudgetSettingsSchema,
} from "@finwish/shared-types";
import { isExclusionViolation } from "../../lib/db-errors";
import { fromCents, toCents } from "../../lib/money";
import { authenticate } from "../auth/authenticate";

const dayBefore = (day: string) => new Date(Date.parse(day) - 86_400_000).toISOString().slice(0, 10);

/** Presupuestos: cómo se organiza la persona (modo) y, en el Detallado, sus topes por categoría. */
export default async function budgetRoutes(app: FastifyInstance) {
  app.get("/finance/budget/settings", { preHandler: authenticate }, async (request, reply) => {
    const [row] = await db.select().from(budgetSettings).where(eq(budgetSettings.userId, request.user.sub));
    if (!row) return reply.send(DEFAULT_BUDGET_SETTINGS);
    const { userId: _userId, ...settings } = row;
    return reply.send(settings);
  });

  app.patch("/finance/budget/settings", { preHandler: authenticate }, async (request, reply) => {
    const result = updateBudgetSettingsSchema.safeParse(request.body);
    if (!result.success) return reply.code(400).send({ details: result.error.issues });
    const [row] = await db
      .insert(budgetSettings)
      .values({ ...result.data, userId: request.user.sub })
      .onConflictDoUpdate({ target: budgetSettings.userId, set: result.data })
      .returning();
    if (!row) throw new Error("No se pudo guardar el presupuesto");
    const { userId: _userId, ...settings } = row;
    return reply.send(settings);
  });

  // Los topes de este mes, con lo gastado y lo que se arrastra
  app.get("/finance/budgets", { preHandler: authenticate }, async (request, reply) => {
    const query = budgetTimeZoneSchema.safeParse(request.query);
    if (!query.success) return reply.code(400).send({ details: query.error.issues });
    const { timeZone } = query.data;
    const userId = request.user.sub;
    const { from, to } = currentMonthRange(new Date(), timeZone);
    const month = from.slice(0, 7);

    const rows = await db.select().from(budgets).where(eq(budgets.userId, userId)).orderBy(budgets.category, budgets.periodStart);
    const current = rows.filter((row) => row.periodStart <= to && (row.periodEnd === null || row.periodEnd >= from));
    if (current.length === 0) return reply.send({ month, budgets: [] });

    // Una sola consulta: lo gastado por categoría y mes, desde el primer tope
    const oldest = rows.reduce((min, row) => (row.periodStart < min ? row.periodStart : min), from);
    const spentMonth = sql<string>`to_char(${financialRecords.transactionDate} at time zone ${timeZone}, 'YYYY-MM')`.as("spent_month");
    const spending = await db
      .select({ category: financialRecords.category, month: spentMonth, total: sum(financialRecords.amount) })
      .from(financialRecords)
      .where(
        and(
          eq(financialRecords.userId, userId),
          eq(financialRecords.type, "EXPENSE"),
          ne(financialRecords.bucketType, "SAVING"),
          gte(financialRecords.transactionDate, dayRange(`${oldest.slice(0, 7)}-01`, timeZone).start),
          lt(financialRecords.transactionDate, dayRange(to, timeZone).endExclusive),
        ),
      )
      .groupBy(financialRecords.category, sql`spent_month`);
    const spent = new Map(spending.map((row) => [`${row.month} ${row.category}`, toCents(row.total)]));

    const items = current.map((cap) => {
      const spentIn = (m: string) => spent.get(`${m} ${cap.category}`) ?? 0;
      const versions = rows
        .filter((row) => row.category === cap.category)
        .map((row) => ({
          from: row.periodStart.slice(0, 7),
          until: row.periodEnd?.slice(0, 7) ?? null,
          limit: toCents(row.limitAmount),
          rollover: row.rolloverUnused,
        }));
      return {
        id: cap.id,
        category: cap.category,
        limitAmount: cap.limitAmount,
        rolloverUnused: cap.rolloverUnused,
        carried: fromCents(carriedInto(month, versions, spentIn)),
        spent: fromCents(spentIn(month)),
      };
    });
    return reply.send({ month, budgets: items });
  });

  app.post("/finance/budgets", { preHandler: authenticate }, async (request, reply) => {
    const result = createBudgetSchema.safeParse(request.body);
    if (!result.success) return reply.code(400).send({ details: result.error.issues });
    const { timeZone, limitAmount, category, rolloverUnused } = result.data;
    try {
      const [budget] = await db
        .insert(budgets)
        .values({
          userId: request.user.sub,
          category,
          rolloverUnused,
          limitAmount: limitAmount.toFixed(2),
          periodStart: currentMonthRange(new Date(), timeZone).from,
          periodEnd: null,
        })
        .returning({ id: budgets.id });
      return reply.code(201).send({ id: budget?.id });
    } catch (error) {
      if (isExclusionViolation(error)) return reply.code(409).send({ message: "Ya tenés un tope para esa categoría" });
      throw error;
    }
  });

  app.patch("/finance/budgets/:id", { preHandler: authenticate }, async (request, reply) => {
    const params = idParamSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ details: params.error.issues });
    const query = budgetTimeZoneSchema.safeParse(request.query);
    if (!query.success) return reply.code(400).send({ details: query.error.issues });
    const result = updateBudgetSchema.safeParse(request.body);
    if (!result.success) return reply.code(400).send({ details: result.error.issues });
    const { from } = currentMonthRange(new Date(), query.data.timeZone);
    const { limitAmount, rolloverUnused } = result.data;
    const changes = {
      ...(limitAmount !== undefined && { limitAmount: limitAmount.toFixed(2) }),
      ...(rolloverUnused !== undefined && { rolloverUnused }),
    };

    const id = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(budgets).where(active(params.data.id, request.user.sub, from)).for("update");
      if (!existing) return null;
      if (existing.periodStart >= from) {
        await tx.update(budgets).set(changes).where(eq(budgets.id, existing.id));
        return existing.id;
      }
      // Viene de meses anteriores: se cierra al mes pasado y sigue uno nuevo, así lo que ya sobró no cambia
      await tx.update(budgets).set({ periodEnd: dayBefore(from) }).where(eq(budgets.id, existing.id));
      const { id: _id, createdAt: _createdAt, ...rest } = existing;
      const [created] = await tx.insert(budgets).values({ ...rest, ...changes, periodStart: from }).returning({ id: budgets.id });
      return created?.id ?? null;
    });
    if (!id) return reply.code(404).send({ message: "Tope no encontrado" });
    return reply.send({ id });
  });

  app.delete("/finance/budgets/:id", { preHandler: authenticate }, async (request, reply) => {
    const params = idParamSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ details: params.error.issues });
    const deleted = await db
      .delete(budgets)
      .where(and(eq(budgets.id, params.data.id), eq(budgets.userId, request.user.sub)))
      .returning({ id: budgets.id });
    if (deleted.length === 0) return reply.code(404).send({ message: "Tope no encontrado" });
    return reply.code(204).send();
  });
}

/** Un tope de esa persona que sigue vigente en el mes que empieza en `from`. */
const active = (id: string, userId: string, from: string) =>
  and(eq(budgets.id, id), eq(budgets.userId, userId), or(isNull(budgets.periodEnd), gte(budgets.periodEnd, from)));

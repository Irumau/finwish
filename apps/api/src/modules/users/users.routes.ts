import type { FastifyInstance } from "fastify";
import { budgets, db, financialRecords, savingsGoals, users } from "@finwish/database";
import { and, eq, isNull } from "drizzle-orm";
import { authenticate } from "../auth/authenticate";
import { toPublicUser } from "./users.mapper";
import { isUniqueViolation } from "../../lib/db-errors";
import {
  updateUserSchema,
  changePasswordSchema,
  createPasswordSchema,
  changeEmailSchema,
  confirmEmailChangeSchema,
  NO_PASSWORD_CODE,
} from "@finwish/shared-types";
import argon2 from "argon2";
import { setRefreshCookie } from "../auth/auth.cookies";
import { createRefreshToken, revokeAllUserTokens } from "../auth/tokens.service";
import { checkOtp, issueOtp, OTP_TTL_MINUTES } from "../auth/otp.service";
import { enqueueEmail } from "../../queues/email.queue";
import { maskEmail } from "../../lib/mask-email";

// Las cuentas creadas con Google no tienen contraseña: para esos cambios primero tienen que crear una.
const NO_PASSWORD = {
  code: NO_PASSWORD_CODE,
  message:
    "Tu cuenta entra con Google y todavía no tiene contraseña. Creá una desde tu perfil.",
};

const EMAIL_TAKEN = { message: "El correo ya está registrado" };
const INVALID_CODE = { message: "El código es incorrecto o ya venció. Pedí uno nuevo." };
/** El código de cambio de correo vale solo para esta cuenta Y esta dirección nueva. */
const changeSubject = (userId: string, newEmail: string) => `${userId}:${newEmail}`;

const HAS_PASSWORD = { message: "Tu cuenta ya tiene contraseña. Para cambiarla te pedimos la actual." };

export default async function userRoutes(app: FastifyInstance) {
  // Devuelve el usuario autenticado (identificado por su access token).
  app.get("/users/me", { preHandler: authenticate }, async (request, reply) => {
    const userId = request.user.sub; // id usuario autenticado

    const [user] = await db.select().from(users).where(eq(users.id, userId));

    if (!user) {
      return reply.code(404).send({ message: "Usuario no encontrado" });
    }

    const userResponse = toPublicUser(user);

    return reply.code(200).send({
      user: userResponse,
    });
  });

  app.put(
    "/users/me/email",
    // Pide la contraseña actual: el límite evita adivinarla con un access token robado.
    { preHandler: authenticate, config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const result = changeEmailSchema.safeParse(request.body);

      if (!result.success) {
        return reply.code(400).send({ details: result.error.issues });
      }

      const { newEmail, currentPassword } = result.data;

      const userId = request.user.sub;
      const [user] = await db
        .select()
        .from(users)
        .limit(1)
        .where(eq(users.id, userId));

      if (!user) {
        return reply.code(404).send({ message: "Usuario no encontrado" });
      }

      if (!user.passwordHash) return reply.code(400).send(NO_PASSWORD);

      const passwordMatches = await argon2.verify(
        user.passwordHash,
        currentPassword,
      );

      if (!passwordMatches)
        return reply
          .code(403)
          .send({ message: "Contraseña actual incorrecta" });

      if (newEmail === user.email)
        return reply.code(400).send({
          message: "El nuevo correo debe ser distinto",
        });

      const [taken] = await db.select({ id: users.id }).from(users).where(eq(users.email, newEmail)).limit(1);
      if (taken) return reply.code(409).send(EMAIL_TAKEN);

      // El correo todavía NO cambia: primero hay que demostrar que la dirección nueva existe y es suya.
      // null = se pidió otro código hace menos de un minuto: ese sigue sirviendo
      const code = await issueOtp("change", changeSubject(userId, newEmail), userId);
      if (code) {
        await enqueueEmail({
          type: "change-email",
          to: newEmail,
          firstName: user.firstName,
          code,
          expiresInMinutes: OTP_TTL_MINUTES,
        });
      }
      return reply.code(202).send();
    },
  );

  // Segundo paso: con el código que llegó a la dirección nueva se hace el cambio.
  app.post(
    "/users/me/email/confirm",
    { preHandler: authenticate, config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const result = confirmEmailChangeSchema.safeParse(request.body);
      if (!result.success) return reply.code(400).send({ details: result.error.issues });
      const { newEmail, code } = result.data;
      const userId = request.user.sub;

      const [user] = await db.select().from(users).where(eq(users.id, userId));
      if (!user) return reply.code(404).send({ message: "Usuario no encontrado" });

      if ((await checkOtp("change", changeSubject(userId, newEmail), code)) !== "ok") {
        return reply.code(403).send(INVALID_CODE);
      }

      let updated;
      try {
        [updated] = await db
          .update(users)
          .set({ email: newEmail, emailVerifiedAt: new Date(), updatedAt: new Date() })
          .where(eq(users.id, userId))
          .returning();
      } catch (error) {
        // Otra persona registró ese correo mientras tanto
        if (isUniqueViolation(error)) return reply.code(409).send(EMAIL_TAKEN);
        throw error;
      }
      if (!updated) return reply.code(404).send({ message: "Usuario no encontrado" });

      // Se cierran las demás sesiones; la de este dispositivo sigue con un refresh token nuevo
      await revokeAllUserTokens(userId);
      setRefreshCookie(reply, await createRefreshToken(userId));

      // Aviso al correo anterior: si no fue el dueño, es la única forma de que se entere
      if (user.emailVerifiedAt) {
        await enqueueEmail({
          type: "email-changed",
          to: user.email,
          firstName: user.firstName,
          newEmail: maskEmail(newEmail),
        }).catch((error: Error) => {
          console.error("[users] no se pudo encolar el aviso al correo anterior:", error.message);
        });
      }
      return reply.send({ message: "Correo actualizado", user: toPublicUser(updated) });
    },
  );

  app.put(
    "/users/me/password",
    { preHandler: authenticate, config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const result = changePasswordSchema.safeParse(request.body);

      if (!result.success) {
        return reply.code(400).send({ details: result.error.issues });
      }

      const { currentPassword, newPassword } = result.data;
      const userId = request.user.sub;

      const [user] = await db.select().from(users).where(eq(users.id, userId));

      if (!user) {
        return reply.code(404).send({ message: "Usuario no encontrado" });
      }

      if (!user.passwordHash) return reply.code(400).send(NO_PASSWORD);

      const passwordMatches = await argon2.verify(
        user.passwordHash,
        currentPassword,
      );

      if (!passwordMatches) {
        return reply
          .code(403)
          .send({ message: "Contraseña actual incorrecta" });
      }

      if (newPassword === currentPassword) {
        return reply.code(400).send({
          message: "La nueva contraseña debe ser distinta de la actual",
        });
      }

      const newPasswordHash = await argon2.hash(newPassword);

      await db
        .update(users)
        .set({
          passwordHash: newPasswordHash,
          updatedAt: new Date(),
        })
        .where(eq(users.id, userId));

      await revokeAllUserTokens(userId);
      return reply.code(204).send();
    },
  );

  // Primera contraseña de una cuenta que entra solo con Google, en dos pasos. El código al correo es obligatorio:
  // con solo la sesión, un access token robado alcanzaría para quedarse con la cuenta.
  app.post(
    "/users/me/password/code",
    { preHandler: authenticate, config: { rateLimit: { max: 3, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const [user] = await db.select().from(users).where(eq(users.id, request.user.sub));
      if (!user) return reply.code(404).send({ message: "Usuario no encontrado" });
      if (user.passwordHash) return reply.code(409).send(HAS_PASSWORD);

      const code = await issueOtp("create", user.email);
      // null = se pidió otro hace menos de un minuto: ese código sigue sirviendo
      if (code) {
        await enqueueEmail({
          type: "create-password",
          to: user.email,
          firstName: user.firstName,
          code,
          expiresInMinutes: OTP_TTL_MINUTES,
        });
      }
      return reply.code(202).send();
    },
  );

  app.post(
    "/users/me/password",
    { preHandler: authenticate, config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const result = createPasswordSchema.safeParse(request.body);
      if (!result.success) return reply.code(400).send({ details: result.error.issues });

      const [user] = await db.select().from(users).where(eq(users.id, request.user.sub));
      if (!user) return reply.code(404).send({ message: "Usuario no encontrado" });
      if (user.passwordHash) return reply.code(409).send(HAS_PASSWORD);

      if ((await checkOtp("create", user.email, result.data.code)) !== "ok") {
        return reply.code(403).send(INVALID_CODE);
      }

      const [updated] = await db
        .update(users)
        .set({ passwordHash: await argon2.hash(result.data.newPassword), updatedAt: new Date() })
        // Si otra pestaña ya creó una, no se pisa
        .where(and(eq(users.id, user.id), isNull(users.passwordHash)))
        .returning();
      if (!updated) return reply.code(409).send(HAS_PASSWORD);

      // No se cierran las sesiones: no había una contraseña anterior que alguien pudiera conocer
      return reply.send({ message: "Contraseña creada", user: toPublicUser(updated) });
    },
  );

  app.patch(
    "/users/me",
    { preHandler: authenticate },
    async (request, reply) => {
      const result = updateUserSchema.safeParse(request.body);

      if (!result.success)
        return reply.code(400).send({ details: result.error.issues });

      const userId = request.user.sub;

      // La moneda base es la unidad de los montos ya guardados (registros, presupuestos, metas):
      // cambiarla con datos cargados los dejaría mezclados, sin convertir. Se bloquea en ese caso.
      if (result.data.currencyCode) {
        const [current] = await db
          .select({ currencyCode: users.currencyCode })
          .from(users)
          .where(eq(users.id, userId));
        if (!current) return reply.code(404).send({ message: "Usuario no encontrado" });

        if (current.currencyCode !== result.data.currencyCode) {
          const [record] = await db.select({ id: financialRecords.id }).from(financialRecords).where(eq(financialRecords.userId, userId)).limit(1);
          const [budget] = await db.select({ id: budgets.id }).from(budgets).where(eq(budgets.userId, userId)).limit(1);
          const [goal] = await db.select({ id: savingsGoals.id }).from(savingsGoals).where(eq(savingsGoals.userId, userId)).limit(1);
          if (record || budget || goal) {
            return reply.code(409).send({
              message: `No se puede cambiar la moneda porque ya tenés registros, presupuestos o metas guardados en ${current.currencyCode}. Tus montos no se convierten solos.`,
            });
          }
        }
      }

      const [updates] = await db
        .update(users)
        .set({
          ...result.data,
          // Mandar el país es elegirlo, aunque sea el mismo que ya tenía
          ...(result.data.countryCode && { regionConfirmedAt: new Date() }),
          updatedAt: new Date(),
        })
        .where(eq(users.id, userId))
        .returning();

      if (!updates) {
        return reply.code(404).send({ message: "Usuario no encontrado" });
      }

      return reply
        .code(200)
        .send({
          message: "Cambios realizados correctamente",
          user: toPublicUser(updates),
        });
    },
  );
}

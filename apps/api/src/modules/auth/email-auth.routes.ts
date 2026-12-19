import type { FastifyInstance } from "fastify";
import { db, users } from "@finwish/database";
import { eq } from "drizzle-orm";
import {
  forgotPasswordSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from "@finwish/shared-types";
import argon2 from "argon2";
import { enqueueEmail } from "../../queues/email.queue";
import { checkOtp, issueOtp, OTP_TTL_MINUTES } from "./otp.service";
import { sendVerificationCode } from "./verification.service";
import { revokeAllUserTokens } from "./tokens.service";
import { clearFailedLogins } from "./login-attempts.service";

const INVALID_CODE = { message: "El código es incorrecto o ya venció. Pedí uno nuevo." };

export default async function emailAuthRoutes(app: FastifyInstance) {
  // Confirma el correo con el código recibido.
  app.post(
    "/auth/verify-email",
    { config: { rateLimit: { max: 10, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const parsed = verifyEmailSchema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ details: parsed.error.issues });
      const { email, code } = parsed.data;

      const check = await checkOtp("verify", email, code);
      if (check !== "ok") return reply.code(400).send(INVALID_CODE);

      const updated = await db
        .update(users)
        .set({ emailVerifiedAt: new Date(), updatedAt: new Date() })
        .where(eq(users.email, email))
        .returning({ id: users.id });
      if (updated.length === 0) return reply.code(400).send(INVALID_CODE);

      return reply.send({ message: "Correo verificado. Ya podés iniciar sesión." });
    },
  );

  // Reenvía el código. Responde siempre igual: no revela si el correo está registrado.
  app.post(
    "/auth/resend-verification",
    { config: { rateLimit: { max: 3, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const parsed = resendVerificationSchema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ details: parsed.error.issues });

      const [user] = await db.select().from(users).where(eq(users.email, parsed.data.email)).limit(1);
      if (user && !user.emailVerifiedAt) await sendVerificationCode(user);

      return reply.code(202).send({ message: "Si el correo corresponde a una cuenta sin verificar, enviamos un código nuevo." });
    },
  );

  // Olvidé mi contraseña: manda un código al correo. Misma respuesta exista o no la cuenta.
  app.post(
    "/auth/forgot-password",
    { config: { rateLimit: { max: 3, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const parsed = forgotPasswordSchema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ details: parsed.error.issues });
      const { email } = parsed.data;

      const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (user) {
        const code = await issueOtp("reset", email);
        if (code) {
          await enqueueEmail({
            type: "reset-password",
            to: email,
            firstName: user.firstName,
            code,
            expiresInMinutes: OTP_TTL_MINUTES,
          });
        }
      }

      return reply.code(202).send({ message: "Si el correo está registrado, te enviamos un código para cambiar la contraseña." });
    },
  );

  // Cambia la contraseña con el código. Cierra todas las sesiones abiertas.
  app.post(
    "/auth/reset-password",
    { config: { rateLimit: { max: 5, timeWindow: "1 minute" } } },
    async (request, reply) => {
      const parsed = resetPasswordSchema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send({ details: parsed.error.issues });
      const { email, code, newPassword } = parsed.data;

      const check = await checkOtp("reset", email, code);
      if (check !== "ok") return reply.code(400).send(INVALID_CODE);

      const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
      if (!user) return reply.code(400).send(INVALID_CODE);

      const passwordHash = await argon2.hash(newPassword);
      const now = new Date();
      await db
        .update(users)
        .set({
          passwordHash,
          updatedAt: now,
          // Si pudo leer el código en su bandeja, también demostró que el correo es suyo.
          emailVerifiedAt: user.emailVerifiedAt ?? now,
        })
        .where(eq(users.id, user.id));

      await revokeAllUserTokens(user.id);
      await clearFailedLogins(email); // por si se había bloqueado por intentos fallidos
      await enqueueEmail({ type: "password-changed", to: email, firstName: user.firstName });

      return reply.send({ message: "Contraseña actualizada. Iniciá sesión con la nueva." });
    },
  );
}

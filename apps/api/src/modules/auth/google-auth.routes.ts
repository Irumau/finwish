import type { FastifyInstance } from "fastify";
import { OAuth2Client } from "google-auth-library";
import { db, users } from "@finwish/database";
import { desc, eq, or, sql } from "drizzle-orm";
import { googleLoginSchema } from "@finwish/shared-types";
import { env } from "../../config/env";
import { isUniqueViolation } from "../../lib/db-errors";
import { toPublicUser } from "../users/users.mapper";
import { setRefreshCookie } from "./auth.cookies";
import { createRefreshToken, revokeAllUserTokens } from "./tokens.service";
import { profileFromPayload } from "./google.profile";

const NOT_CONFIGURED = { message: "El inicio con Google no está disponible por ahora." };
const INVALID = { message: "No pudimos validar tu cuenta de Google. Probá de nuevo." };

export default async function googleAuthRoutes(app: FastifyInstance) {
  const client = env.GOOGLE_CLIENT_ID ? new OAuth2Client(env.GOOGLE_CLIENT_ID) : null;

  // La web pregunta acá si debe mostrar el botón. El ID de cliente es público (viaja en el HTML de cualquier sitio con Google).
  app.get("/auth/config", async () => ({ googleClientId: env.GOOGLE_CLIENT_ID || null }));

  app.post(
    "/auth/google",
    { config: { rateLimit: { max: 10, timeWindow: "2 minute" } } },
    async (request, reply) => {
      if (!client) return reply.code(503).send(NOT_CONFIGURED);

      const parsed = googleLoginSchema.safeParse(request.body);
      if (!parsed.success) return reply.code(400).send(INVALID);

      // Google firma el token; la librería comprueba firma, caducidad, emisor y que sea para NUESTRO ID de cliente.
      let profile;
      try {
        const ticket = await client.verifyIdToken({
          idToken: parsed.data.credential,
          audience: env.GOOGLE_CLIENT_ID,
        });
        profile = profileFromPayload(ticket.getPayload());
      } catch {
        return reply.code(401).send(INVALID);
      }
      if (!profile) return reply.code(401).send(INVALID);

      const [existing] = await db
        .select()
        .from(users)
        .where(or(eq(users.googleSub, profile.sub), eq(users.email, profile.email)))
        // Quien cambió su correo puede dejar dos filas posibles: manda la que ya está vinculada a esta cuenta de Google
        .orderBy(desc(sql`coalesce(${users.googleSub} = ${profile.sub}, false)`))
        .limit(1);

      let user = existing;
      let isNewUser = false;

      if (!user) {
        try {
          [user] = await db
            .insert(users)
            .values({
              email: profile.email,
              googleSub: profile.sub,
              passwordHash: null,
              firstName: profile.firstName,
              lastName: profile.lastName,
              emailVerifiedAt: new Date(), // Google ya verificó el correo
            })
            .returning();
          isNewUser = true;
        } catch (error) {
          // Carrera: otra pestaña lo creó justo antes. Que el usuario reintente.
          if (isUniqueViolation(error)) return reply.code(409).send({ message: "Probá de nuevo." });
          throw error;
        }
      } else if (user.googleSub && user.googleSub !== profile.sub) {
        // El correo ya está vinculado a OTRA cuenta de Google: no se pisa.
        return reply.code(409).send({ message: "Ese correo ya está vinculado a otra cuenta de Google." });
      } else if (!user.googleSub) {
        // Cuenta existente con el mismo correo: se vincula (Google garantiza que el correo es de esta persona).
        // Si el correo nunca se había verificado, quien registró la cuenta pudo no ser el dueño del correo:
        // se borra esa contraseña y se cierran sus sesiones, para que no conserve el acceso.
        const unverified = !user.emailVerifiedAt;
        [user] = await db
          .update(users)
          .set({
            googleSub: profile.sub,
            emailVerifiedAt: user.emailVerifiedAt ?? new Date(),
            ...(unverified && { passwordHash: null }),
            updatedAt: new Date(),
          })
          .where(eq(users.id, user.id))
          .returning();
        if (unverified) await revokeAllUserTokens(existing!.id);
      }

      if (!user) return reply.code(500).send({ message: "No se pudo iniciar sesión." });

      const accessToken = app.jwt.sign({ sub: user.id });
      setRefreshCookie(reply, await createRefreshToken(user.id));

      return reply.send({ message: "Login exitoso", user: toPublicUser(user), accessToken, isNewUser });
    },
  );
}

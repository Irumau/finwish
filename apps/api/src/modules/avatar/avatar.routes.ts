import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { db, users } from "@finwish/database";
import { env } from "../../config/env";
import { withinDailyLimit } from "../../lib/daily-limit";
import { authenticate } from "../auth/authenticate";
import { toPublicUser } from "../users/users.mapper";
import { cleanJpeg } from "./clean-jpeg";
import { deleteAvatar, parseCloudinaryUrl, uploadAvatar } from "./cloudinary";

const MAX_BYTES = 600_000; // la web la manda recortada en 512×512: pesa mucho menos
const CHANGES_PER_DAY = 20;

const account = parseCloudinaryUrl(env.CLOUDINARY_URL);
if (env.CLOUDINARY_URL && !account) console.warn("[avatar] CLOUDINARY_URL no es válida: tiene que ser cloudinary://<clave>:<secreto>@<nube>");

const NOT_FOUND = { message: "Usuario no encontrado" };
const NOT_CONFIGURED = { message: "Las fotos de perfil todavía no están disponibles." };

/** Cambia la foto guardada y devuelve cuál había antes. La fila se bloquea para que dos cambios juntos no dejen una suelta. */
async function replaceAvatar(userId: string, next: { url: string; publicId: string } | null) {
  return db.transaction(async (tx) => {
    const [before] = await tx.select({ publicId: users.avatarPublicId }).from(users).where(eq(users.id, userId)).for("update");
    if (!before) return null;
    const [user] = await tx
      .update(users)
      .set({ avatarUrl: next?.url ?? null, avatarPublicId: next?.publicId ?? null, updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning();
    return user ? { user, previous: before.publicId } : null;
  });
}

/** Borra de Cloudinary una foto que ya no usa nadie. Si falla, solo queda ocupando lugar: no se molesta a la persona. */
async function discard(publicId: string | null) {
  if (!account || !publicId) return;
  await deleteAvatar(account, publicId).catch((error: Error) => console.warn(`[avatar] quedó una foto sin borrar (${publicId}): ${error.message}`));
}

export default async function avatarRoutes(app: FastifyInstance) {
  // Solo en estas rutas: el resto de la API sigue aceptando nada más que JSON
  app.addContentTypeParser("image/jpeg", { parseAs: "buffer", bodyLimit: MAX_BYTES }, (_request, body, done) => done(null, body));

  app.put(
    "/users/me/avatar",
    { preHandler: authenticate, bodyLimit: MAX_BYTES, config: { rateLimit: { max: 6, timeWindow: "1 minute" } } },
    async (request, reply) => {
      if (!account) return reply.code(503).send(NOT_CONFIGURED);
      // El tipo que declara el navegador no alcanza: se revisa y rearma el archivo
      const file = Buffer.isBuffer(request.body) ? cleanJpeg(request.body) : null;
      if (!file) return reply.code(400).send({ message: "Esa imagen no se puede usar. Probá con otra." });
      const userId = request.user.sub;
      if (!(await withinDailyLimit("avatar", userId, CHANGES_PER_DAY))) {
        return reply.code(429).send({ message: "Cambiaste la foto muchas veces hoy. Probá de nuevo mañana." });
      }

      let saved;
      try {
        saved = await uploadAvatar(account, file);
      } catch (error) {
        console.error("[avatar] no se pudo subir:", (error as Error).message);
        return reply.code(502).send({ message: "No pudimos guardar la foto. Probá de nuevo en unos minutos." });
      }

      let changed;
      try {
        changed = await replaceAvatar(userId, saved);
      } catch (error) {
        await discard(saved.publicId);
        throw error;
      }
      if (!changed) {
        await discard(saved.publicId);
        return reply.code(404).send(NOT_FOUND);
      }
      await discard(changed.previous);
      return reply.send({ message: "Foto actualizada", user: toPublicUser(changed.user) });
    },
  );

  app.delete("/users/me/avatar", { preHandler: authenticate }, async (request, reply) => {
    const changed = await replaceAvatar(request.user.sub, null);
    if (!changed) return reply.code(404).send(NOT_FOUND);
    await discard(changed.previous);
    return reply.send({ message: "Foto quitada", user: toPublicUser(changed.user) });
  });
}

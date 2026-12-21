import type { FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { db, products } from "@finwish/database";
import { idParamSchema } from "@finwish/shared-types";
import { decodeDataImage } from "../../lib/product-image";

export default async function productImageRoutes(app: FastifyInstance) {
  // Foto de un producto guardada incrustada. Es pública a propósito: la pide una etiqueta <img>, que no puede
  // mandar el token, y el producto es global (no tiene datos de ningún usuario). Solo sirve imágenes raster
  // validadas, con `nosniff`, para que el navegador nunca las interprete como otra cosa.
  app.get("/products/:id/image", async (request, reply) => {
    const params = idParamSchema.safeParse(request.params);
    if (!params.success) return reply.code(400).send({ message: "Identificador no válido" });

    const [row] = await db
      .select({ imageUrl: products.imageUrl })
      .from(products)
      .where(eq(products.id, params.data.id));
    const image = row?.imageUrl ? decodeDataImage(row.imageUrl) : null;
    if (!image) return reply.code(404).send({ message: "Imagen no encontrada" });

    return reply
      .header("Content-Type", image.contentType)
      .header("Cache-Control", "public, max-age=86400")
      .header("X-Content-Type-Options", "nosniff")
      .header("Cross-Origin-Resource-Policy", "cross-origin")
      .send(image.bytes);
  });
}

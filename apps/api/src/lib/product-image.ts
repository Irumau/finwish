/**
 * Imágenes de producto guardadas incrustadas (`data:image/…;base64,…`, así las entrega Google Shopping).
 * Para no mandar decenas de KB en base64 dentro de cada listado, la API las sirve aparte como una imagen normal
 * (`GET /products/:id/image`) y el listado solo lleva esa ruta.
 */
const DATA_IMAGE = /^data:image\/(webp|png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/;

export const PRODUCT_IMAGE_PREFIX = "/api/v1";

export const isDataImage = (value: string | null | undefined): value is string =>
  typeof value === "string" && value.startsWith("data:");

export const productImagePath = (productId: string) => `${PRODUCT_IMAGE_PREFIX}/products/${productId}/image`;

/** Decodifica una imagen incrustada; null si no es de un tipo raster permitido (SVG y otros quedan afuera). */
export function decodeDataImage(value: string): { contentType: string; bytes: Buffer } | null {
  const match = DATA_IMAGE.exec(value);
  if (!match) return null;
  return { contentType: `image/${match[1]}`, bytes: Buffer.from(match[2]!, "base64") };
}

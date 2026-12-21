/**
 * Imagen de una oferta que viene de un proveedor (dato externo, no confiable).
 * Se aceptan dos formas:
 *  - una URL http(s) normal;
 *  - una imagen RASTER incrustada (`data:image/webp|png|jpeg;base64,…`): Bright Data (Google Shopping) entrega
 *    así las miniaturas. SVG queda afuera a propósito (puede llevar scripts).
 * Todo lo demás (otro esquema, tipo raro, base64 inválido o demasiado grande) se descarta y la oferta queda sin foto.
 */
const MAX_URL_LENGTH = 2048;
/** ~110 KB de imagen: las miniaturas de Google Shopping pesan unos 20-40 KB. */
export const MAX_DATA_IMAGE_LENGTH = 150_000;
const DATA_IMAGE = /^data:image\/(?:webp|png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/;

export function acceptImage(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const value = raw.trim();
  if (value.startsWith("data:")) {
    return value.length <= MAX_DATA_IMAGE_LENGTH && DATA_IMAGE.test(value) ? value : undefined;
  }
  try {
    const url = new URL(value);
    if ((url.protocol === "http:" || url.protocol === "https:") && url.toString().length <= MAX_URL_LENGTH) {
      return url.toString();
    }
  } catch {
    /* no es una URL */
  }
  return undefined;
}

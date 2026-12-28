/** Lado de la foto que manda la web. Exigirlo exacto evita imágenes que pesan poco y al abrirlas ocupan gigas. */
export const PHOTO_SIDE = 512;

const FRAME = new Set([0xc0, 0xc2]); // tamaño y colores (JPEG común o progresivo)
const TABLES = new Set([0xdb, 0xc4, 0xdd]); // lo que hace falta para decodificar

/**
 * Rearma una foto JPEG solo con lo necesario para dibujarla y devuelve null si algo no cierra.
 * Quedan afuera los comentarios, los metadatos y todo lo que venga después del final: ahí es donde se esconde código
 * en un archivo que además es una imagen válida. No interpreta los píxeles: eso lo rehace Cloudinary.
 */
export function cleanJpeg(file: Buffer): Buffer | null {
  if (file.length < 4 || file[0] !== 0xff || file[1] !== 0xd8) return null;
  const parts = [file.subarray(0, 2)];
  let at = 2;
  let framed = false;
  let scanned = false;

  while (at + 1 < file.length) {
    if (file[at] !== 0xff) return null;
    const marker = file[at + 1]!;
    if (marker === 0xff) {
      at += 1; // relleno permitido entre partes
      continue;
    }
    if (marker === 0xd9) {
      if (!scanned) return null;
      return Buffer.concat([...parts, file.subarray(at, at + 2)]);
    }
    if (at + 4 > file.length) return null;
    const length = file.readUInt16BE(at + 2);
    let end = at + 2 + length;
    if (length < 2 || end > file.length) return null;

    if (FRAME.has(marker)) {
      if (framed || length < 11) return null;
      if (file.readUInt16BE(at + 5) !== PHOTO_SIDE || file.readUInt16BE(at + 7) !== PHOTO_SIDE) return null;
      framed = true;
    } else if (marker === 0xda) {
      if (!framed) return null;
      scanned = true;
      // Los píxeles comprimidos siguen hasta la próxima marca de verdad (FF00 y FFD0–FFD7 son parte de ellos)
      while (end + 1 < file.length && !(file[end] === 0xff && file[end + 1] !== 0 && !(file[end + 1]! >= 0xd0 && file[end + 1]! <= 0xd7))) end += 1;
    } else if (!TABLES.has(marker)) {
      // Comentarios (FE) y datos de programas (E0–EF) se descartan; cualquier otra cosa no es una foto normal
      if (marker !== 0xfe && (marker < 0xe0 || marker > 0xef)) return null;
      at = end;
      continue;
    }
    parts.push(file.subarray(at, end));
    at = end;
  }
  return null; // sin final
}

import { createHash } from "node:crypto";
import { modelCode } from "./similarity";

// Palabras que no ayudan a identificar un producto (relleno y marketing).
const STOPWORDS = new Set([
  "de", "del", "la", "las", "el", "los", "un", "una", "y", "o", "con", "sin", "para", "por", "en", "al",
  "the", "and", "or", "for", "with", "of", "in", "to", "a", "an",
  "nuevo", "nueva", "original", "oferta", "envio", "envío", "gratis", "full", "pack",
  "new", "free", "shipping", "sale", "oficial", "official", "garantia", "garantía",
]);

/** Minúsculas, sin tildes ni signos; descarta relleno y fragmentos de 1 letra. */
export function tokenize(title: string): string[] {
  return title
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "") // quita tildes: "batería" -> "bateria"
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter((t) => t.length > 0 && !STOPWORDS.has(t) && (t.length >= 2 || /\d/.test(t)));
}

/**
 * Texto que se le envía al proveedor: tokens únicos, en el orden original, máximo 8.
 * Si la tienda publica el código de modelo y el título no lo trae, va adelante: es lo que mejor identifica al producto.
 */
export function buildSearchQuery(title: string, model?: string, maxTokens = 8): string {
  const seen = new Set<string>();
  const out: string[] = [];
  const code = modelCode(model);
  const compactTitle = tokenize(title).join("");
  const text = code && !compactTitle.includes(code) ? `${code} ${title}` : title;
  for (const token of tokenize(text)) {
    if (seen.has(token)) continue;
    seen.add(token);
    out.push(token);
    if (out.length >= maxTokens) break;
  }
  return out.join(" ");
}

export const isValidGtin = (value: string | undefined): value is string =>
  value !== undefined && /^\d{8}$|^\d{12,14}$/.test(value);

/**
 * Clave de caché. Es GLOBAL (no lleva userId): dos usuarios que buscan lo mismo comparten
 * resultado. Con GTIN la clave es el código (títulos distintos del mismo producto coinciden);
 * sin GTIN se usan los tokens ORDENADOS, para que "iphone 15 pro" y "pro iphone 15" coincidan.
 */
export function buildCacheKey(input: {
  provider: string;
  country: string;
  query: string;
  gtin?: string;
}): string {
  const identity = isValidGtin(input.gtin)
    ? `gtin:${input.gtin}`
    : `q:${[...new Set(tokenize(input.query))].sort().join(" ")}`;
  return createHash("sha256")
    .update(`${input.provider}|${input.country.toUpperCase()}|${identity}`)
    .digest("hex");
}

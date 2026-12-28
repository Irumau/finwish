/**
 * Convierte textos de precio tal como los muestra Google ("$6.99", "$ 129.999", "US$ 99,90",
 * "€1.299,00", "R$ 1.299,90") en { price, currency }. Devuelve null si no hay forma segura:
 * es mejor descartar una oferta que mostrar un precio o una moneda equivocados.
 */

/** Símbolo/código -> moneda. El código puede venir pegado al número ("ARS42,343.48", así lo escribe Amazon). Se prueban en orden: los específicos antes que el "$" suelto. */
const CURRENCY_MARKERS: Array<[RegExp, string]> = [
  [/US\$|(?<![A-Z])USD(?![A-Z])/i, "USD"],
  [/R\$|(?<![A-Z])BRL(?![A-Z])/i, "BRL"],
  [/MX\$|(?<![A-Z])MXN(?![A-Z])/i, "MXN"],
  [/AR\$|(?<![A-Z])ARS(?![A-Z])/i, "ARS"],
  [/COL\$|(?<![A-Z])COP(?![A-Z])/i, "COP"],
  [/(?<![A-Z])CLP(?![A-Z])/i, "CLP"],
  [/\$U\b|(?<![A-Z])UYU(?![A-Z])/i, "UYU"],
  [/\bS\/|(?<![A-Z])PEN(?![A-Z])/i, "PEN"],
  [/€|(?<![A-Z])EUR(?![A-Z])/i, "EUR"],
  [/£|(?<![A-Z])GBP(?![A-Z])/i, "GBP"],
];

function detectCurrency(text: string, fallbackCurrency: string): string | null {
  for (const [pattern, code] of CURRENCY_MARKERS) if (pattern.test(text)) return code;
  const generic = text.match(/(?<![A-Za-z])([A-Z]{3})(?![A-Za-z])/); // otro código ISO escrito, p. ej. "CAD 25.00"
  if (generic?.[1]) return generic[1];
  // "$" a secas es ambiguo (USD, ARS, COP, ...): se usa la moneda local del mercado consultado
  if (text.includes("$")) return fallbackCurrency;
  return null; // sin símbolo o con uno desconocido (¥, ₩...): no se adivina
}

/**
 * Normaliza un número con separadores de miles y decimales en cualquier convención.
 *  - Con punto Y coma, el último que aparece es el decimal.
 *  - Con un solo tipo de separador: si aparece varias veces o deja EXACTAMENTE 3 dígitos
 *    detrás (y 1-3 delante), es de miles ("1.299" -> 1299, "129.999" -> 129999);
 *    en otro caso es decimal ("12,99" -> 12.99). Nadie fija precios con 3 decimales.
 */
export function parseLocalizedNumber(raw: string): number | null {
  const s = raw.replace(/[\s  ]/g, "");
  if (!/^\d[\d.,]*$/.test(s)) return null;

  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  let normalized: string;

  if (lastDot !== -1 && lastComma !== -1) {
    const decimal = lastDot > lastComma ? "." : ",";
    const thousands = decimal === "." ? "," : ".";
    normalized = s.split(thousands).join("").replace(decimal, ".");
  } else if (lastDot !== -1 || lastComma !== -1) {
    const sep = lastDot !== -1 ? "." : ",";
    const parts = s.split(sep);
    const [head = "", tail = ""] = parts;
    const isThousands =
      parts.length > 2 || (tail.length === 3 && head.length >= 1 && head.length <= 3 && head !== "0");
    normalized = isThousands ? parts.join("") : `${head}.${tail}`;
  } else {
    normalized = s;
  }

  const n = Number(normalized);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
}

export function parsePriceText(
  text: unknown,
  fallbackCurrency: string,
): { price: number; currency: string } | null {
  if (typeof text !== "string") return null;
  const raw = text.trim();
  if (!raw) return null;
  // Rangos ("$5 - $9") no son un precio concreto
  if (/\d\s*[-–—]\s*\D{0,4}\d/.test(raw)) return null;

  const currency = detectCurrency(raw, fallbackCurrency);
  if (!currency) return null;

  const token = raw.match(/\d[\d.,\s  ]*/)?.[0]?.trim();
  if (!token) return null;
  const price = parseLocalizedNumber(token.replace(/[.,\s]+$/, ""));
  return price === null ? null : { price, currency };
}

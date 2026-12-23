import type { CheerioAPI } from "cheerio";

/** Códigos que identifican un producto en cualquier tienda. */
export type ProductIdentifiers = { gtin?: string; model?: string };

/**
 * Código de barras (EAN/UPC/GTIN) válido, o undefined. Se comprueba el dígito verificador: muchas tiendas ponen
 * ahí un código interno. Un GTIN-14 que empieza con 0 es un EAN-13 con relleno y se guarda como EAN-13.
 */
export function normalizeGtin(value: unknown): string | undefined {
  if (typeof value !== "string" && typeof value !== "number") return undefined;
  let code = String(value).replace(/[\s-]/g, "");
  if (!/^(\d{8}|\d{12,14})$/.test(code) || /^0+$/.test(code)) return undefined;
  const digits = [...code].map(Number).reverse();
  const sum = digits.reduce((total, digit, i) => total + digit * (i % 2 === 1 ? 3 : 1), 0);
  if (sum % 10 !== 0) return undefined;
  if (code.length === 14 && code.startsWith("0")) code = code.slice(1);
  // Prefijos 02 y 20-29: códigos de uso interno de cada comercio, no identifican al producto afuera
  return code.length === 13 && /^(02|2)/.test(code) ? undefined : code;
}

const cleanModel = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined;
  const text = value.replace(/[\u200e\u200f]/g, "").replace(/\s+/g, " ").trim();
  return text.length >= 2 && text.length <= 60 && !/^(n\/?a|no aplica|gen[eé]rico|generic|sin modelo|-+)$/i.test(text) ? text : undefined;
};

// Nombres de las filas en las tablas de características (Mercado Libre, Amazon en español e inglés, y tiendas comunes)
const MODEL_LABEL = /^(modelo|modelo alfanum[eé]rico|n[uú]mero de modelo( del producto)?|model number|item model number)$/i;
const PART_LABEL = /^(n[uú]mero de pieza( del fabricante)?|manufacturer part number|part number|mpn)$/i;
const GTIN_LABEL = /^(gtin|ean|upc|c[oó]digo (universal de producto|de barras)|global trade identification number|n[uú]mero de identificaci[oó]n de comercio global)$/i;

/** Lee los códigos del JSON-LD del producto y, si faltan, de la tabla de características de la página. */
export function extractIdentifiers($: CheerioAPI, product: Record<string, unknown> | undefined): ProductIdentifiers {
  const offers = [product?.offers].flat().filter((o): o is Record<string, unknown> => o !== null && typeof o === "object");
  const gtins = (node: Record<string, unknown> | undefined) =>
    ["gtin13", "gtin", "gtin14", "gtin12", "gtin8", "ean"].map((key) => normalizeGtin(node?.[key])).find(Boolean);
  // En las ofertas puede haber un código por variante: solo sirve si todas dicen el mismo
  const offerGtins = new Set(offers.map(gtins).filter(Boolean));

  const table: { gtin?: string; model?: string; part?: string } = {};
  $("tr").each((_, row) => {
    const cells = $(row).children("th, td");
    if (cells.length !== 2) return;
    const label = cells.eq(0).text().replace(/[\u200e\u200f:]/g, "").replace(/\s+/g, " ").trim();
    if (label.length > 60) return;
    const value = cells.eq(1).text();
    if (MODEL_LABEL.test(label)) table.model ??= cleanModel(value);
    else if (PART_LABEL.test(label)) table.part ??= cleanModel(value);
    // Amazon puede listar varios códigos del mismo producto: alcanza con el primero válido
    else if (GTIN_LABEL.test(label)) table.gtin ??= value.split(/[,;]/).map(normalizeGtin).find(Boolean);
  });

  const declared = product?.model;
  const jsonModel = cleanModel(declared && typeof declared === "object" ? (declared as Record<string, unknown>).name : declared);
  // Un `mpn` igual al `sku` es el código interno de la tienda, no el del fabricante
  const mpn = product?.mpn !== product?.sku ? cleanModel(product?.mpn) : undefined;

  const gtin = gtins(product) ?? (offerGtins.size === 1 ? [...offerGtins][0] : undefined) ?? table.gtin;
  const model = jsonModel ?? table.model ?? table.part ?? mpn;
  return { ...(gtin && { gtin }), ...(model && { model }) };
}

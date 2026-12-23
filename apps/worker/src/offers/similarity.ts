/**
 * ¿Esta oferta es el MISMO producto que el original, uno PARECIDO, o algo distinto?
 * Se compara el título y, si la tienda lo publica, el modelo del fabricante.
 *
 *  - "exact":   mismo código de modelo, o casi todas las palabras y especificaciones coinciden.
 *  - "similar": misma línea/marca, sin conflictos de especificaciones (alternativa razonable).
 *  - null:      otro producto: se descarta (otro tamaño, otra frecuencia, otro modelo...).
 */
export type MatchLevel = "exact" | "similar";

const STOPWORDS = new Set([
  "de", "del", "la", "el", "los", "las", "para", "con", "y", "e", "en", "por", "un", "una", "sin", "al", "o",
  "the", "for", "with", "and", "of", "to", "in", "a",
  // unidades de tamaño: "27 pulgadas" y "27-inch" deben contar igual
  "pulgadas", "pulgada", "pulg", "inch", "inches",
]);

/** Minúsculas y sin tildes. */
const normalize = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

type Specs = {
  sizes: Set<number>; // pulgadas
  refresh: Set<number>; // Hz
  resolution: Set<string>; // 4k | qhd | fhd
  storage: Set<string>; // "256gb", "1000gb"
};

export function extractSpecs(title: string): Specs {
  const t = normalize(title);
  const specs: Specs = { sizes: new Set(), refresh: new Set(), resolution: new Set(), storage: new Set() };

  for (const m of t.matchAll(/(\d{2,3}(?:[.,]\d)?)\s*(?:pulgadas?|pulg\b\.?|"|''|-\s?inch(?:es)?\b|\s?inch(?:es)?\b|-\s?in\b)/g)) {
    specs.sizes.add(Math.round(parseFloat(m[1]!.replace(",", "."))));
  }
  for (const m of t.matchAll(/(\d{2,3})\s?hz\b/g)) specs.refresh.add(Number(m[1]));
  if (/\b(8k|4k|uhd|2160p)\b/.test(t)) specs.resolution.add("4k");
  if (/\b(1440p|qhd|2k)\b/.test(t)) specs.resolution.add("qhd");
  if (/\b(1080p|fhd|full ?hd)\b/.test(t)) specs.resolution.add("fhd");
  for (const m of t.matchAll(/(\d+)\s?(gb|tb)\b/g)) {
    const gb = m[2] === "tb" ? Number(m[1]) * 1000 : Number(m[1]);
    specs.storage.add(`${gb}gb`);
  }
  return specs;
}

const SPEC_TOKEN = /^\d+(hz|gb|tb|mb|mah|mp|ms|w|v|k|p|in|cm|mm|kg|g|pulgadas)$/;
const TECH_TOKEN = /^(hdmi|usb|ddr|wifi|dp|ps|bt|bluetooth|type)\d*$/;

/** Códigos de modelo: palabras con letras Y números ("E275B-FW180T"), sin contar especificaciones. Van compactos. */
export function extractModelCodes(title: string): string[] {
  const codes = new Set<string>();
  for (const raw of normalize(title).split(/\s+/)) {
    const token = raw.replace(/^[^a-z0-9]+|[^a-z0-9]+$/g, "");
    const compact = token.replace(/[^a-z0-9]/g, "");
    if (compact.length < 5 || !/[a-z]/.test(compact) || !/\d/.test(compact)) continue;
    if (SPEC_TOKEN.test(compact) || TECH_TOKEN.test(compact)) continue;
    codes.add(compact);
  }
  return [...codes];
}

const codesMatch = (a: string, b: string) =>
  a === b || (Math.min(a.length, b.length) >= 6 && (a.startsWith(b) || b.startsWith(a)));

/**
 * El modelo que publica la tienda, si es un código de verdad ("GS25F14"). Los de varias palabras se descartan:
 * "iPhone 15" también aparece en "iPhone 15 Pro Max", que es otro producto.
 */
export function modelCode(model: string | undefined): string | null {
  return model && !/\s/.test(model.trim()) ? (extractModelCodes(model)[0] ?? null) : null;
}

const mentionsCode = (code: string, offer: string) =>
  extractModelCodes(offer).some((o) => codesMatch(code, o)) ||
  (code.length >= 6 && normalize(offer).replace(/[^a-z0-9]/g, "").includes(code));

/** La oferta nombra un código de modelo y no es ninguno de los del original. */
export function namesOtherModel(original: string, offer: string, model?: string): boolean {
  const own = modelCode(model);
  const codes = [...extractModelCodes(original), ...(own ? [own] : [])];
  return codes.length > 0 && extractModelCodes(offer).length > 0 && !codes.some((c) => mentionsCode(c, offer));
}

const significantTokens = (title: string) =>
  normalize(title)
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 2 && !STOPWORDS.has(w));

/** Hay conflicto si ambos lados declaran el dato y no comparten ningún valor. */
const conflicts = (a: Set<unknown>, b: Set<unknown>) => a.size > 0 && b.size > 0 && ![...a].some((v) => b.has(v));

export function classifyMatch(original: string, offer: string, model?: string): MatchLevel | null {
  const level = classifyByTitle(original, offer, modelCode(model));
  // El código que publica la tienda puede ser interno: contradecirlo no descarta la oferta, pero ya no es "el mismo producto"
  return level === "exact" && namesOtherModel(original, offer, model) ? "similar" : level;
}

function classifyByTitle(original: string, offer: string, ownModel: string | null): MatchLevel | null {
  const a = extractSpecs(original);
  const b = extractSpecs(offer);
  if (conflicts(a.sizes, b.sizes) || conflicts(a.refresh, b.refresh) || conflicts(a.resolution, b.resolution) || conflicts(a.storage, b.storage)) {
    return null;
  }

  const origCodes = extractModelCodes(original);
  const offerCodes = extractModelCodes(offer);
  const modelMatch = [...origCodes, ...(ownModel ? [ownModel] : [])].some((c) => mentionsCode(c, offer));
  if (modelMatch) return "exact";
  const modelConflict = origCodes.length > 0 && offerCodes.length > 0;

  // Fracción de las palabras significativas del original que aparecen en la oferta
  const origTokens = [...new Set(significantTokens(original))];
  const offerTokens = new Set(significantTokens(offer));
  if (origTokens.length === 0) return null;
  const overlap = origTokens.filter((w) => offerTokens.has(w)).length / origTokens.length;

  if (modelConflict) return overlap >= 0.6 ? "similar" : null; // otro modelo de la misma línea
  const specCount = a.sizes.size + a.refresh.size + a.resolution.size + a.storage.size;
  if ((overlap >= 0.75 && specCount >= 2) || (overlap >= 0.9 && specCount >= 1)) return "exact";
  if (overlap >= 0.5) return "similar";
  return null;
}

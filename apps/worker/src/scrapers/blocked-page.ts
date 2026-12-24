/** Texto típico de las páginas con las que una tienda frena a un robot. */
const BLOCK_PATTERNS = [
  /Enter the characters you see below/i, // Amazon (captcha)
  /Type the characters you see in this image/i,
  /validateCaptcha/i,
  /To discuss automated access to Amazon data/i,
  /Sorry, we just need to make sure you're not a robot/i,
  /Just a moment\.\.\./i, // Cloudflare
  /cf-chl-|challenge-platform|Attention Required! \| Cloudflare/i,
  /px-captcha|Press (&|&amp;) Hold/i, // PerimeterX
  /\bAccess Denied\b/i, // Akamai
  /unusual traffic/i,
  /verify you are (a )?human/i,
  /Verifica que eres (una persona|humano)/i,
];

/**
 * Captchas que viven en páginas GRANDES (Temu mete todo el estado de la app en el HTML, 600 KB+).
 * Se prueban contra el TEXTO VISIBLE (lo que ve una persona), no contra el HTML, porque el HTML de una
 * página real también puede traer esas frases dentro de sus traducciones.
 */
const VISIBLE_TEXT_PATTERNS = [
  /Verificaci[oó]n de seguridad/i,
  /Security verification/i,
  /Haz clic en el tipo de veh[ií]culo/i,
  /Click on the (type of )?vehicle/i,
  /Please verify you are a human/i,
];

/**
 * Las tiendas suelen REDIRIGIR al robot a una página de verificación (Shein: /risk/challenge?captcha_type=...).
 * Esa dirección lo delata aunque el contenido de la página no tenga ninguna frase típica.
 */
export function isChallengeUrl(rawUrl: string): boolean {
  try {
    const url = new URL(rawUrl);
    if (url.searchParams.has("captcha_type")) return true;
    return /^\/(risk\/challenge|captcha|errors_page\/validateCaptcha|gz\/account-verification|sorry\/|cdn-cgi\/challenge-platform)/i.test(url.pathname);
  } catch {
    return false;
  }
}

/** Una página real de producto pesa mucho; las de bloqueo son chicas. Sirve para no dar falsos positivos. */
const REAL_PAGE_MIN_BYTES = 150_000;

/**
 * ¿Esto es una página de bloqueo / captcha en vez del producto? Heurística: por código HTTP
 * (403, 429), por texto visible de captcha, o por texto característico en una página chica.
 */
export function looksBlocked(html: string, status?: number | null, visibleText?: string, finalUrl?: string): boolean {
  if (status === 403 || status === 429) return true;
  if (finalUrl && isChallengeUrl(finalUrl)) return true;
  if (visibleText && VISIBLE_TEXT_PATTERNS.some((pattern) => pattern.test(visibleText))) return true;
  if (html.length >= REAL_PAGE_MIN_BYTES) return false;
  return BLOCK_PATTERNS.some((pattern) => pattern.test(html));
}

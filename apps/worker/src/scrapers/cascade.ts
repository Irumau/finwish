import { FetchError } from "../lib/safe-fetch";
import type { ScrapeData } from "./level1-http.scraper";
import { satisfies, type Level2Result, type Need } from "./level2";

export type CascadeDeps = {
  level1: (url: string) => Promise<ScrapeData>;
  level2: (url: string, need: Need) => Promise<Level2Result>;
};

/**
 * ¿Vale la pena pasar al nivel 2 tras este error del nivel 1? Solo cuando la tienda nos frena
 * (403) o está caída y ya se agotaron los reintentos. Nunca ante un bloqueo SSRF, un 404, un fallo
 * de red (se reintenta de la forma normal) ni contenido que no es una página.
 */
export function shouldEscalate(error: FetchError, isLastAttempt: boolean): boolean {
  if (error.kind !== "http" || error.status === undefined) return false;
  if (error.status === 403) return true;
  const transientHttp = error.status >= 500 || error.status === 408 || error.status === 425 || error.status === 429;
  return transientHttp && isLastAttempt;
}

const defined = (d: ScrapeData): Partial<ScrapeData> =>
  Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined)) as Partial<ScrapeData>;

/**
 * Nivel 1 (HTTP simple, gratis y rápido) y, si no alcanza, nivel 2 (navegador / desbloqueo).
 * Devuelve los datos y por dónde se obtuvieron. Si el nivel 1 falla sin motivo para escalar,
 * relanza su error tal cual (el job decide si reintentar).
 */
export async function scrapeCascade(
  url: string,
  options: { need: Need; isLastAttempt: boolean },
  deps: CascadeDeps,
): Promise<{ data: ScrapeData; via: string }> {
  let partial: ScrapeData | null = null;
  let level1Error: unknown;

  try {
    const data = await deps.level1(url);
    if (satisfies(data, options.need)) return { data, via: "level1" };
    partial = data;
  } catch (error) {
    if (!(error instanceof FetchError) || !shouldEscalate(error, options.isLastAttempt)) throw error;
    level1Error = error;
  }

  const level2 = await deps.level2(url, options.need);
  if (level2) {
    // Lo que el nivel 1 sí había obtenido se conserva si el nivel 2 no lo trajo
    const data = partial ? ({ ...partial, ...defined(level2.data) } as ScrapeData) : level2.data;
    return { data, via: level2.via };
  }
  if (partial) return { data: partial, via: "level1" };
  throw level1Error;
}

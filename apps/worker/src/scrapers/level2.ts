import type { SearchBudget } from "../offers/budget";
import { isComplete, type ScrapeData } from "./level1-http.scraper";

/** Qué se necesita del resultado: ficha completa (producto nuevo) o solo el precio (re-chequeo). */
export type Need = "complete" | "price";

/** Un scraper de nivel 2: renderiza o desbloquea la página y devuelve sus datos, o lanza un error. */
export interface Level2Scraper {
  readonly id: string;
  /** true si cada llamada gasta una cuota limitada (se le aplica presupuesto). */
  readonly paid: boolean;
  /** Tope de tiempo por llamada (por defecto 45 s). */
  readonly timeoutMs?: number;
  scrape(url: string, signal: AbortSignal): Promise<ScrapeData>;
}

export type Level2Slot = {
  scraper: Level2Scraper;
  budget?: SearchBudget;
  /** Si se define, el scraper solo se usa con las URLs que cumplan (p. ej. un servicio de pago solo para Amazon). */
  appliesTo?: (url: string) => boolean;
};
export type Level2Result = { data: ScrapeData; via: string } | null;

export const satisfies = (data: ScrapeData, need: Need) =>
  need === "complete" ? isComplete(data) : data.price !== undefined && data.currency !== undefined;

const fieldCount = (d: ScrapeData) =>
  [d.title, d.imageUrl, d.storeName, d.price, d.currency].filter((v) => v !== undefined).length;

type Options = {
  need: Need;
  /** "first" = producto nuevo; "refresh" = re-chequeo (el presupuesto pausa los refrescos al acercarse al tope). */
  kind: "first" | "refresh";
  log?: (message: string) => void;
};

/**
 * Prueba los scrapers en orden y devuelve el primero que da lo que se necesita. Los de pago pasan
 * por su presupuesto (se consume ANTES de llamar y se devuelve si la llamada falla). Si ninguno
 * alcanza, devuelve el resultado parcial más completo, o null.
 */
export async function scrapeLevel2(url: string, slots: Level2Slot[], options: Options): Promise<Level2Result> {
  const log = options.log ?? (() => {});
  let best: { data: ScrapeData; via: string } | null = null;

  for (const { scraper, budget, appliesTo } of slots) {
    if (appliesTo && !appliesTo(url)) continue; // no corresponde a esta tienda: ni se intenta ni se gasta cupo
    let refund: (() => Promise<void>) | undefined;
    if (budget) {
      const spent = await budget.tryConsume(options.kind);
      if (!spent.ok) {
        log(`${scraper.id} omitido (presupuesto: ${spent.reason})`);
        continue;
      }
      refund = spent.refund;
    }

    const controller = new AbortController();
    const timeoutMs = scraper.timeoutMs ?? 45_000;
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const data = await Promise.race([
        scraper.scrape(url, controller.signal),
        new Promise<never>((_, reject) =>
          controller.signal.addEventListener("abort", () => reject(new Error(`tiempo agotado (${timeoutMs} ms)`)), { once: true }),
        ),
      ]);
      if (satisfies(data, options.need)) return { data, via: scraper.id };
      if (!best || fieldCount(data) > fieldCount(best.data)) best = { data, via: scraper.id };
      log(`${scraper.id} no obtuvo todos los datos`);
    } catch (error) {
      // Una llamada fallida no se cobra, salvo que el scraper avise que ya se facturó (`billed`).
      if (refund && !(error as { billed?: boolean }).billed) await refund().catch(() => {});
      log(`${scraper.id} falló: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      clearTimeout(timer);
    }
  }

  return best && fieldCount(best.data) > 0 ? best : null;
}

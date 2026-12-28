/**
 * Diagnóstico de scraping de UNA url, sin base de datos ni Redis.
 *   pnpm --filter @finwish/worker scrape:debug <url> [--save] [--unlocker] [--no-playwright] [--raw]
 *   (la URL se normaliza igual que en la API; --raw la usa tal cual)
 *
 * - Nivel 1 (HTTP) y Playwright corren siempre (Playwright salvo --no-playwright; es gratis).
 * - --unlocker usa Bright Data Web Unlocker: GASTA 1 crédito del cupo compartido.
 * - --scraperapi usa ScraperAPI: GASTA créditos (Amazon = 5). Con --render ejecuta el JS de la página (10) y con
 *   --premium usa proxies premium (10; 25 juntos).
 * - --save guarda el HTML en apps/worker/debug-html/ (git-ignorado) para escribir extractores.
 * Nunca imprime la clave de Bright Data.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { normalizeProductUrl } from "@finwish/shared-types";
import { env } from "../config/env";
import { looksBlocked } from "./blocked-page";
import { fetchStorePage } from "./level1";
import { explainAmazon, parseProductPage } from "./site-extractors";
import { PlaywrightScraper } from "./level2-playwright.scraper";
import { ScraperApiScraper } from "./level2-scraperapi.scraper";
import { BrightDataUnlockerScraper } from "./level2-unlocker.scraper";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(`--${name}`);
// La URL puede venir como argumento o en la variable SCRAPE_URL. En Windows un "&" corta el comando
// (cmd.exe lo toma como separador), así que para enlaces largos conviene la variable:
//   PowerShell:  $env:SCRAPE_URL = "<url completa>"; pnpm --filter @finwish/worker scrape:debug --save
const rawArg = args.find((a) => !a.startsWith("--")) ?? process.env.SCRAPE_URL;
// Misma normalización que usa la API al guardar un producto (--raw la desactiva).
let url = rawArg;
if (rawArg && !flag("raw")) {
  try {
    url = normalizeProductUrl(rawArg);
    if (url !== rawArg) console.log(`URL normalizada:\n  de:  ${rawArg.slice(0, 120)}${rawArg.length > 120 ? "…" : ""}\n  a:   ${url}`);
  } catch {
    console.error("La URL no es válida.");
    process.exitCode = 1;
    url = undefined;
  }
}

function report(label: string, html: string, finalUrl: string, status: number | null, text?: string) {
  const data = parseProductPage(html, finalUrl);
  console.log(`\n=== ${label} ===`);
  console.log(`estado HTTP: ${status ?? "?"} | tamaño: ${html.length} bytes | URL final: ${finalUrl}`);
  console.log(`¿parece bloqueo?: ${looksBlocked(html, status ?? undefined, text, finalUrl) ? "SÍ" : "no"}`);
  console.log("datos:", JSON.stringify(data, null, 2));
  if (data.price === undefined && /(^|\.)amazon\./i.test(new URL(finalUrl).hostname)) {
    console.log("sin precio. Lo que dice Amazon:", JSON.stringify(explainAmazon(html), null, 2));
  }
}

function save(label: string, html: string, text?: string) {
  if (!flag("save") || !url) return;
  mkdirSync("debug-html", { recursive: true });
  const host = new URL(url).hostname.replace(/[^a-z0-9.-]/gi, "_");
  const file = `debug-html/${host}-${label}-${Date.now()}.html`;
  writeFileSync(file, html);
  console.log(`HTML guardado en apps/worker/${file}`);
  if (text) {
    writeFileSync(file.replace(/\.html$/, ".txt"), text);
    console.log(`Texto visible guardado en apps/worker/${file.replace(/\.html$/, ".txt")}`);
  }
}

async function main() {
  if (!url) {
    console.error("Uso: scrape:debug <url> [--save] [--unlocker] [--scraperapi [--render] [--premium]] [--no-playwright] [--raw]  (o define SCRAPE_URL)");
    process.exitCode = 1;
    return;
  }
  const allowPrivate = env.SCRAPER_ALLOW_PRIVATE_HOSTS;

  try {
    const { html, finalUrl } = await fetchStorePage(url, { allowPrivateHosts: allowPrivate });
    report("Nivel 1 (HTTP)", html, finalUrl, 200);
    save("n1", html);
  } catch (e) {
    console.log(`\n=== Nivel 1 (HTTP) ===\nfalló: ${(e as Error).message}`);
  }

  let playwright: PlaywrightScraper | null = null;
  if (!flag("no-playwright")) {
    playwright = new PlaywrightScraper({ allowPrivateHosts: allowPrivate, maxConcurrent: 1 });
    try {
      const r = await playwright.renderHtml(url, AbortSignal.timeout(45_000));
      report("Playwright", r.html, r.finalUrl, r.status, r.text);
      save("playwright", r.html, r.text);
    } catch (e) {
      console.log(`\n=== Playwright ===\nfalló: ${(e as Error).message}`);
    }
  }

  if (flag("unlocker")) {
    if (!env.BRIGHTDATA_API_KEY || !env.BRIGHTDATA_UNLOCKER_ZONE) {
      console.log("\n=== Web Unlocker ===\nfalta BRIGHTDATA_API_KEY o BRIGHTDATA_UNLOCKER_ZONE en el .env");
    } else {
      console.log("\n(Web Unlocker: esto gasta 1 crédito de Bright Data)");
      const unlocker = new BrightDataUnlockerScraper({ apiKey: env.BRIGHTDATA_API_KEY, zone: env.BRIGHTDATA_UNLOCKER_ZONE });
      try {
        const r = await unlocker.fetchRaw(url, AbortSignal.timeout(60_000));
        report("Web Unlocker", r.html, r.finalUrl, r.status);
        save("unlocker", r.html);
      } catch (e) {
        console.log(`\n=== Web Unlocker ===\nfalló: ${(e as Error).message}`);
      }
    }
  }

  if (flag("scraperapi")) {
    if (!env.SCRAPERAPI_KEY) {
      console.log("\n=== ScraperAPI ===\nfalta SCRAPERAPI_KEY en el .env");
    } else {
      console.log(`\n(ScraperAPI: esto gasta créditos. Amazon = 5; --render = 10; --premium = 10; ambos = 25${flag("render") || flag("premium") ? " | modo: " + [flag("render") && "render", flag("premium") && "premium"].filter(Boolean).join("+") : ""})`);
      try {
        const r = await new ScraperApiScraper({ apiKey: env.SCRAPERAPI_KEY, render: flag("render"), premium: flag("premium") }).fetchRaw(url, AbortSignal.timeout(70_000));
        report("ScraperAPI", r.html, url, r.status);
        save("scraperapi", r.html);
      } catch (e) {
        console.log(`\n=== ScraperAPI ===\nfalló: ${(e as Error).message}`);
      }
    }
  }

  await playwright?.close();
}

main().catch((e) => {
  console.error("Error inesperado:", (e as Error).message);
  process.exitCode = 1;
});

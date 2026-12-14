import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BrightDataUnlockerScraper } from "./level2-unlocker.scraper";

const KEY = "clave-secreta-de-prueba";
const productHtml = `<html><head><script type="application/ld+json">{"@type":"Product","name":"Monitor","offers":{"@type":"Offer","price":"99.90","priceCurrency":"USD"}}</script></head></html>`;
const url = "https://93.184.216.34/producto"; // IP pública escrita a mano: no hace falta DNS en las pruebas
const signal = new AbortController().signal;

function scraper(respond: (init: RequestInit) => Response) {
  const calls: RequestInit[] = [];
  const fetchFn = (async (_u: unknown, init: RequestInit) => { calls.push(init); return respond(init); }) as unknown as typeof fetch;
  return { calls, s: new BrightDataUnlockerScraper({ apiKey: KEY, zone: "finwish_unlocker", fetchFn }) };
}

describe("BrightDataUnlockerScraper", () => {
  it("manda zona, URL y formato raw con la clave en el encabezado, y parsea el HTML", async () => {
    const { calls, s } = scraper(() => new Response(productHtml));
    const data = await s.scrape(url, signal);
    assert.deepEqual([data.title, data.price, data.currency], ["Monitor", 99.9, "USD"]);
    const init = calls[0]!;
    assert.equal((init.headers as Record<string, string>).Authorization, `Bearer ${KEY}`);
    assert.deepEqual(JSON.parse(init.body as string), { zone: "finwish_unlocker", url, format: "raw" });
  });
  it("un error HTTP lanza sin incluir la clave en el mensaje", async () => {
    const { s } = scraper(() => new Response("x", { status: 402 }));
    await assert.rejects(() => s.scrape(url, signal), (e: Error) => e.message.includes("402") && !e.message.includes(KEY));
  });
  it("una página de bloqueo (200) lanza marcada como ya facturada", async () => {
    const { s } = scraper(() => new Response("<h4>Enter the characters you see below</h4>"));
    await assert.rejects(() => s.scrape(url, signal), (e: Error & { billed?: boolean }) => e.billed === true);
  });
  it("no le pasa al servicio destinos internos", async () => {
    const { calls, s } = scraper(() => new Response(productHtml));
    await assert.rejects(() => s.scrape("http://127.0.0.1/admin", signal));
    await assert.rejects(() => s.scrape("http://169.254.169.254/latest/meta-data", signal));
    assert.equal(calls.length, 0);
  });
  it("exige apiKey y zone", () => {
    assert.throws(() => new BrightDataUnlockerScraper({ apiKey: "", zone: "z" }));
    assert.throws(() => new BrightDataUnlockerScraper({ apiKey: "k", zone: "" }));
  });
});

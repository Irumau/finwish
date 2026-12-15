import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { ScraperApiScraper } from "./level2-scraperapi.scraper";

const KEY = "clave-secreta-de-prueba";
const productHtml = `<html><head><script type="application/ld+json">{"@type":"Product","name":"Monitor","offers":{"@type":"Offer","price":"99.90","priceCurrency":"USD"}}</script></head></html>`;
const url = "https://93.184.216.34/dp/B08TQB3CDZ"; // IP pública escrita a mano: no hace falta DNS en las pruebas
const signal = new AbortController().signal;

function scraper(respond: (requested: URL) => Response | Error) {
  const requested: URL[] = [];
  const fetchFn = (async (input: URL) => {
    requested.push(input);
    const result = respond(input);
    if (result instanceof Error) throw result;
    return result;
  }) as unknown as typeof fetch;
  return { requested, s: new ScraperApiScraper({ apiKey: KEY, fetchFn }) };
}

describe("ScraperApiScraper", () => {
  it("pide la página con la clave y la URL codificadas, y parsea el HTML", async () => {
    const { requested, s } = scraper(() => new Response(productHtml));
    const data = await s.scrape(url, signal);
    assert.deepEqual([data.title, data.price, data.currency], ["Monitor", 99.9, "USD"]);
    assert.equal(requested[0]!.searchParams.get("api_key"), KEY);
    assert.equal(requested[0]!.searchParams.get("url"), url);
  });
  it("render y premium se piden solo si se activan", async () => {
    const plain = scraper(() => new Response(productHtml));
    await plain.s.scrape(url, signal);
    assert.equal(plain.requested[0]!.searchParams.has("render"), false);
    assert.equal(plain.requested[0]!.searchParams.has("premium"), false);

    const requested: URL[] = [];
    const fetchFn = (async (input: URL) => { requested.push(input); return new Response(productHtml); }) as unknown as typeof fetch;
    await new ScraperApiScraper({ apiKey: KEY, fetchFn, render: true, premium: true }).scrape(url, signal);
    assert.equal(requested[0]!.searchParams.get("render"), "true");
    assert.equal(requested[0]!.searchParams.get("premium"), "true");
  });
  it("un error HTTP lanza sin incluir la clave ni la URL del pedido", async () => {
    const { s } = scraper(() => new Response("x", { status: 500 }));
    await assert.rejects(() => s.scrape(url, signal), (e: Error) => e.message.includes("500") && !e.message.includes(KEY));
  });
  it("clave inválida o sin créditos (401/403) da un mensaje claro", async () => {
    const { s } = scraper(() => new Response("x", { status: 403 }));
    await assert.rejects(() => s.scrape(url, signal), /créditos/);
  });
  it("un fallo de red NO deja pasar el mensaje original (puede traer la URL con la clave)", async () => {
    const { s } = scraper((req) => new Error(`fetch failed: ${req.toString()}`));
    await assert.rejects(() => s.scrape(url, signal), (e: Error) => !e.message.includes(KEY) && /red/.test(e.message));
  });
  it("una página de bloqueo (200) lanza marcada como ya cobrada", async () => {
    const { s } = scraper(() => new Response("<h4>Enter the characters you see below</h4>"));
    await assert.rejects(() => s.scrape(url, signal), (e: Error & { billed?: boolean }) => e.billed === true);
  });
  it("no le pasa al servicio destinos internos", async () => {
    const { requested, s } = scraper(() => new Response(productHtml));
    await assert.rejects(() => s.scrape("http://127.0.0.1/admin", signal));
    await assert.rejects(() => s.scrape("http://169.254.169.254/latest/meta-data", signal));
    assert.equal(requested.length, 0);
  });
  it("exige la clave", () => {
    assert.throws(() => new ScraperApiScraper({ apiKey: "" }));
  });
});

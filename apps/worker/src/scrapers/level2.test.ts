import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SearchBudget } from "../offers/budget";
import { MemoryCounters } from "../offers/stores";
import type { ScrapeData } from "./level1-http.scraper";
import { scrapeLevel2, type Level2Scraper } from "./level2";

const full: ScrapeData = { title: "Producto", price: 100, currency: "USD", source: "site" };
const onlyTitle: ScrapeData = { title: "Producto", source: "none" };

function fake(id: string, paid: boolean, run: () => Promise<ScrapeData>): Level2Scraper & { calls: number } {
  const s = { id, paid, calls: 0, scrape: async () => { s.calls++; return run(); } };
  return s;
}
const budget = (limit: number) => new SearchBudget("t", new MemoryCounters(), { limit, window: "month", hourlyLimit: 100, softRatio: 0.8 });

describe("scrapeLevel2", () => {
  it("devuelve el primero que da lo necesario y no llama al siguiente", async () => {
    const a = fake("a", false, async () => full);
    const b = fake("b", true, async () => full);
    const r = await scrapeLevel2("https://x.com/p", [{ scraper: a }, { scraper: b }], { need: "complete", kind: "first" });
    assert.equal(r?.via, "a");
    assert.equal(b.calls, 0);
  });
  it("si el primero falla, pasa al siguiente", async () => {
    const a = fake("a", false, async () => { throw new Error("captcha"); });
    const b = fake("b", false, async () => full);
    const logs: string[] = [];
    const r = await scrapeLevel2("https://x.com/p", [{ scraper: a }, { scraper: b }], { need: "complete", kind: "first", log: (m) => logs.push(m) });
    assert.equal(r?.via, "b");
    assert.ok(logs.some((l) => l.includes("a falló: captcha")));
  });
  it("si ninguno alcanza, devuelve el parcial más completo; sin nada, null", async () => {
    const a = fake("a", false, async () => ({ source: "none" }));
    const b = fake("b", false, async () => onlyTitle);
    assert.equal((await scrapeLevel2("https://x.com/p", [{ scraper: a }, { scraper: b }], { need: "complete", kind: "first" }))?.via, "b");
    assert.equal(await scrapeLevel2("https://x.com/p", [{ scraper: a }], { need: "complete", kind: "first" }), null);
  });
  it("need=price acepta un resultado con precio aunque falte el título", async () => {
    const a = fake("a", false, async () => ({ price: 5, currency: "ARS", source: "site" }));
    assert.equal((await scrapeLevel2("https://x.com/p", [{ scraper: a }], { need: "price", kind: "refresh" }))?.via, "a");
  });
  it("el presupuesto se consume antes de llamar y, agotado, el scraper de pago se omite", async () => {
    const paid = fake("paid", true, async () => full);
    const slot = { scraper: paid, budget: budget(2) };
    for (let i = 0; i < 2; i++) await scrapeLevel2("https://x.com/p", [slot], { need: "complete", kind: "first" });
    assert.equal(paid.calls, 2);
    const logs: string[] = [];
    const r = await scrapeLevel2("https://x.com/p", [slot], { need: "complete", kind: "first", log: (m) => logs.push(m) });
    assert.equal(r, null);
    assert.equal(paid.calls, 2, "no llama al proveedor de pago sin cupo");
    assert.ok(logs.some((l) => l.includes("exhausted")));
  });
  it("una llamada fallida devuelve la cuota; una ya facturada (billed) no", async () => {
    const failing = fake("f", true, async () => { throw new Error("HTTP 500"); });
    const billed = fake("b", true, async () => { throw Object.assign(new Error("bloqueo"), { billed: true }); });
    const b1 = budget(1);
    await scrapeLevel2("https://x.com/p", [{ scraper: failing, budget: b1 }], { need: "complete", kind: "first" });
    await scrapeLevel2("https://x.com/p", [{ scraper: failing, budget: b1 }], { need: "complete", kind: "first" });
    assert.equal(failing.calls, 2, "la cuota volvió, así que pudo reintentar");
    const b2 = budget(1);
    await scrapeLevel2("https://x.com/p", [{ scraper: billed, budget: b2 }], { need: "complete", kind: "first" });
    await scrapeLevel2("https://x.com/p", [{ scraper: billed, budget: b2 }], { need: "complete", kind: "first" });
    assert.equal(billed.calls, 1, "ya se gastó: la segunda se omite");
  });
  it("los refrescos se pausan al pasar el 80 % del tope, pero los productos nuevos siguen", async () => {
    const paid = fake("paid", true, async () => full);
    const slot = { scraper: paid, budget: budget(5) };
    for (let i = 0; i < 4; i++) await scrapeLevel2("https://x.com/p", [slot], { need: "complete", kind: "first" });
    assert.equal(await scrapeLevel2("https://x.com/p", [slot], { need: "price", kind: "refresh" }), null, "refresh pausado");
    assert.equal((await scrapeLevel2("https://x.com/p", [slot], { need: "complete", kind: "first" }))?.via, "paid");
  });
  it("un scraper colgado se corta por tiempo", async () => {
    const slow = { id: "slow", paid: false, timeoutMs: 30, scrape: () => new Promise<ScrapeData>(() => {}) };
    const t0 = Date.now();
    assert.equal(await scrapeLevel2("https://x.com/p", [{ scraper: slow }], { need: "complete", kind: "first" }), null);
    assert.ok(Date.now() - t0 < 1000);
  });
  it("un scraper con appliesTo solo se usa con las tiendas que le corresponden (y no gasta cupo en las demás)", async () => {
    const paid = fake("paid", true, async () => full);
    const slot = { scraper: paid, budget: budget(1), appliesTo: (u: string) => u.includes("amazon") };
    assert.equal(await scrapeLevel2("https://temu.com/p", [slot], { need: "complete", kind: "first" }), null);
    assert.equal(paid.calls, 0);
    assert.equal((await scrapeLevel2("https://www.amazon.com/dp/B0CHHSFMRL", [slot], { need: "complete", kind: "first" }))?.via, "paid");
    assert.equal(paid.calls, 1, "el cupo de 1 seguía intacto después de la tienda que no correspondía");
  });
});

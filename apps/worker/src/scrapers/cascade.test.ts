import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FetchError } from "../lib/safe-fetch";
import { scrapeCascade, shouldEscalate } from "./cascade";
import type { ScrapeData } from "./level1-http.scraper";
import type { Level2Result } from "./level2";

const full: ScrapeData = { title: "P", price: 10, currency: "USD", source: "json-ld" };
const l2full: Level2Result = { data: { title: "P2", price: 20, currency: "USD", source: "site" }, via: "playwright" };

function deps(level1: () => Promise<ScrapeData>, level2: () => Promise<Level2Result>) {
  const calls = { l1: 0, l2: 0 };
  return {
    calls,
    deps: {
      level1: async () => { calls.l1++; return level1(); },
      level2: async () => { calls.l2++; return level2(); },
    },
  };
}
const opts = { need: "complete" as const, isLastAttempt: false };

describe("shouldEscalate", () => {
  it("403 escala siempre; 5xx/429 solo en el último intento", () => {
    assert.equal(shouldEscalate(new FetchError("x", "http", 403), false), true);
    assert.equal(shouldEscalate(new FetchError("x", "http", 503), false), false);
    assert.equal(shouldEscalate(new FetchError("x", "http", 503), true), true);
    assert.equal(shouldEscalate(new FetchError("x", "http", 429), true), true);
  });
  it("nunca escala por SSRF, 404, red ni contenido que no es página", () => {
    assert.equal(shouldEscalate(new FetchError("x", "blocked"), true), false);
    assert.equal(shouldEscalate(new FetchError("x", "http", 404), true), false);
    assert.equal(shouldEscalate(new FetchError("x", "network"), true), false);
    assert.equal(shouldEscalate(new FetchError("x", "content"), true), false);
    assert.equal(shouldEscalate(new FetchError("x", "too_large"), true), false);
  });
});

describe("scrapeCascade", () => {
  it("si el nivel 1 alcanza, no toca el nivel 2", async () => {
    const { deps: d, calls } = deps(async () => full, async () => l2full);
    const r = await scrapeCascade("https://x.com", opts, d);
    assert.equal(r.via, "level1");
    assert.equal(calls.l2, 0);
  });
  it("nivel 1 incompleto -> nivel 2, conservando lo que el nivel 1 sí tenía", async () => {
    const partial: ScrapeData = { title: "Título N1", imageUrl: "https://img/x.jpg", source: "opengraph" };
    const { deps: d } = deps(async () => partial, async () => ({ data: { price: 20, currency: "USD", source: "site" }, via: "playwright" }));
    const r = await scrapeCascade("https://x.com", opts, d);
    assert.equal(r.via, "playwright");
    assert.deepEqual([r.data.title, r.data.imageUrl, r.data.price], ["Título N1", "https://img/x.jpg", 20]);
  });
  it("403 del nivel 1 -> nivel 2", async () => {
    const { deps: d } = deps(async () => { throw new FetchError("x", "http", 403); }, async () => l2full);
    assert.equal((await scrapeCascade("https://x.com", opts, d)).via, "playwright");
  });
  it("error de red o SSRF: se relanza y el nivel 2 NO se toca", async () => {
    for (const kind of ["network", "blocked"] as const) {
      const { deps: d, calls } = deps(async () => { throw new FetchError("x", kind); }, async () => l2full);
      await assert.rejects(() => scrapeCascade("https://x.com", { ...opts, isLastAttempt: true }, d), FetchError);
      assert.equal(calls.l2, 0);
    }
  });
  it("503 en un intento intermedio se relanza (se reintenta); en el último pasa al nivel 2", async () => {
    const down = async (): Promise<ScrapeData> => { throw new FetchError("x", "http", 503); };
    const a = deps(down, async () => l2full);
    await assert.rejects(() => scrapeCascade("https://x.com", opts, a.deps));
    assert.equal(a.calls.l2, 0);
    const b = deps(down, async () => l2full);
    assert.equal((await scrapeCascade("https://x.com", { ...opts, isLastAttempt: true }, b.deps)).via, "playwright");
  });
  it("si el nivel 2 no obtiene nada: devuelve el parcial del nivel 1, o relanza el error original", async () => {
    const partial: ScrapeData = { title: "Solo título", source: "opengraph" };
    const a = deps(async () => partial, async () => null);
    assert.equal((await scrapeCascade("https://x.com", opts, a.deps)).via, "level1");
    const original = new FetchError("prohibido", "http", 403);
    const b = deps(async () => { throw original; }, async () => null);
    await assert.rejects(() => scrapeCascade("https://x.com", opts, b.deps), (e) => e === original);
  });
});

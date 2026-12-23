import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildSearchQuery } from "../offers/query";
import { OfferSearchService } from "../offers/offer-search.service";
import { PAID_POLICY } from "../offers/policy";
import { computeRelatedOffers } from "../offers/related";
import { classifyMatch, modelCode } from "../offers/similarity";
import { MemoryLocks, MemorySearchCache } from "../offers/stores";
import type { RawOffer, SearchProvider } from "../providers/types";
import { normalizeGtin } from "./identifiers";
import { parseProductHtml } from "./level1-http.scraper";

const page = (jsonLd: object, body = "") =>
  parseProductHtml(`<script type="application/ld+json">${JSON.stringify({ "@type": "Product", name: "X", ...jsonLd })}</script>${body}`, "https://tienda.com/x");
const row = (label: string, value: string) => `<table><tr><th>${label}</th><td>${value}</td></tr></table>`;

describe("normalizeGtin", () => {
  it("acepta EAN, UPC y GTIN-14, y pasa el GTIN-14 con relleno a EAN-13", () => {
    assert.equal(normalizeGtin("4006381333931"), "4006381333931");
    assert.equal(normalizeGtin("0 36000 29145 2"), "036000291452");
    assert.equal(normalizeGtin("05010993918430"), "5010993918430");
  });
  it("descarta códigos con mal dígito verificador, internos o que no son un GTIN", () => {
    for (const bad of ["4006381333932", "2000000000008", "0000000000000", "MLA66276964", "12345", null, {}]) {
      assert.equal(normalizeGtin(bad), undefined, String(bad));
    }
  });
});

describe("códigos en la página", () => {
  it("lee el GTIN y el modelo del JSON-LD", () => {
    const data = page({ gtin13: "4006381333931", model: { name: "WH-1000XM5" } });
    assert.deepEqual([data.gtin, data.model], ["4006381333931", "WH-1000XM5"]);
  });
  it("lee el modelo de la tabla de Mercado Libre y los códigos de la de Amazon", () => {
    assert.equal(page({ sku: "MLA1" }, row("<div>Modelo</div>", "<span>GS25F14</span>")).model, "GS25F14");
    const amazon = page({}, row(" Model Number ", " \u200eF2861 ") + row("Global Trade Identification Number", "05010993918430, 05010993918447"));
    assert.deepEqual([amazon.gtin, amazon.model], ["5010993918430", "F2861"]);
  });
  it("ignora el mpn que es el código interno de la tienda y los GTIN distintos por variante", () => {
    assert.equal(page({ sku: "A-1234", mpn: "A-1234" }).model, undefined);
    assert.equal(page({ offers: [{ gtin13: "4006381333931" }, { gtin13: "5010993918430" }] }).gtin, undefined);
  });
});

describe("modelo en la búsqueda y la comparación", () => {
  it("solo cuenta como código si es una palabra con letras y números", () => {
    assert.equal(modelCode("WH-1000XM5"), "wh1000xm5");
    for (const other of ["iPhone 15", "Deco Mini 7 V2", "Negro", undefined]) assert.equal(modelCode(other), null);
  });
  it("lo agrega a la búsqueda solo si el título no lo trae", () => {
    assert.match(buildSearchQuery("Monitor Gigabyte 144hz", "GS25F14"), /^gs25f14 monitor/);
    assert.equal(buildSearchQuery("Auriculares Sony WH-1000XM5", "WH1000XM5"), "auriculares sony wh 1000xm5");
  });
  it("mismo código = mismo producto; otro código = a lo sumo parecido", () => {
    const title = "Monitor Gigabyte 25 pulgadas 144hz";
    assert.equal(classifyMatch(title, "Gigabyte GS25F14 LED", "GS25F14"), "exact");
    assert.equal(classifyMatch(title, "Monitor Gigabyte 25 pulgadas 144hz G25F2"), "exact");
    assert.equal(classifyMatch(title, "Monitor Gigabyte 25 pulgadas 144hz G25F2", "GS25F14"), "similar");
  });
});

describe("búsqueda por código de barras", () => {
  const offer = (title: string, url: string, price = 95): RawOffer => ({ storeName: "Otra", title, url, price, currency: "ARS" });
  const run = async (byTitle: RawOffer[], byCode: RawOffer[], gtin?: string, model?: string) => {
    const asked: string[] = [];
    const provider: SearchProvider = {
      id: "p", paid: true, supports: () => true,
      search: async (q) => (asked.push(q.gtin ?? q.query), q.gtin ? byCode : byTitle),
    };
    const [outcome] = await computeRelatedOffers({
      product: { title: "Mochila Urbana Samsonite Negra", url: "https://t.com/1", price: 100, currency: "ARS", ...(gtin && { gtin }), ...(model && { model }) },
      countries: ["AR"], slots: [{ provider, policy: PAID_POLICY }],
      service: new OfferSearchService({ cache: new MemorySearchCache(), locks: new MemoryLocks() }),
      convert: () => null, recentlyViewed: true,
    });
    return { asked, offers: outcome!.offers };
  };
  const GTIN = "4006381333931";
  const similar = offer("Mochila Samsonite viaje", "https://o.com/1");

  it("busca por código solo si por título no apareció el mismo producto", async () => {
    const exact = offer("Samsonite KJ4X09 mochila", "https://o.com/2");
    assert.equal((await run([similar], [], undefined)).asked.length, 1);
    assert.equal((await run([similar], [], GTIN)).asked[1], GTIN);
    assert.equal((await run([exact], [], GTIN, "KJ4X09")).asked.length, 1);
  });
  it("lo que encuentra por código y se parece es el mismo producto; lo que no se parece se descarta", async () => {
    const { offers } = await run([similar], [offer("Samsonite Mochila Negra ofertón", "https://o.com/3", 90), offer("Funda de celular", "https://o.com/4")], GTIN);
    assert.deepEqual(offers.map((o) => [o.url, o.match]), [["https://o.com/3", "exact"], ["https://o.com/1", "similar"]]);
  });
});

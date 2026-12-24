import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { knownStore, pollDelay, retryDelay } from "./policy";

describe("ayudante de la PC", () => {
  it("abre solo tiendas conocidas", () => {
    assert.equal(knownStore("https://www.mercadolibre.com.ar/x/up/MLAU1"), "mercadolibre.com.ar");
    assert.equal(knownStore("https://articulo.mercadolibre.com.co/MCO-1"), "articulo.mercadolibre.com.co");
    for (const url of ["https://es.aliexpress.com/item/1.html", "https://www.amazon.co.uk/dp/B0", "https://ar.shein.com/a-p-1.html"]) {
      assert.notEqual(knownStore(url), null, url);
    }
  });
  it("abre los enlaces de Compartir", () => {
    assert.equal(knownStore("https://meli.la/327v1nr"), "meli.la");
    assert.equal(knownStore("https://meli.la.otro.com/327v1nr"), null);
  });
  it("no abre páginas desconocidas ni las que imitan a una tienda", () => {
    for (const url of [
      "https://mercadolibre.com.ar.otro.com/x",
      "https://nomercadolibre.com/x",
      "https://mercadolibre.com.ar@otro.com/x",
      "http://www.mercadolibre.com.ar/x",
      "https://www.mercadolibre.com.ar:8443/x",
      "https://otra.com/mercadolibre.com.ar",
      "https://192.168.0.1/",
      "nada",
    ]) {
      assert.equal(knownStore(url), null, url);
    }
  });
  it("espera cada vez más tras cada fallo", () => {
    assert.deepEqual([1, 2, 3, 9].map((n) => retryDelay(n) / 3_600_000), [1, 6, 24, 24]);
  });
  it("mira la base seguido solo si hubo productos nuevos hace poco", () => {
    assert.equal(pollDelay(60_000), 60_000);
    assert.equal(pollDelay(3_600_000), 600_000);
    assert.equal(pollDelay(0, true), 3_600_000); // con el canal de avisos, duerme
  });
});

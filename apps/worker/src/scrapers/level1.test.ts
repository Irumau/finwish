import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { FetchError } from "../lib/safe-fetch";
import { readLevel1 } from "./level1";

const url = "https://www.amazon.com/dp/B0FMKQKK1D";
const price = (text: string) => `<span class="a-price"><span class="a-offscreen">${text}</span></span>`;
const page = (body: string) => `<html><head><title>Amazon.com: Figura</title></head><body><span id="productTitle"> Figura de acción </span>${body}</body></html>`;

describe("nivel 1 (HTTP simple)", () => {
  it("lee el precio de Amazon, que no está en los datos estructurados", () => {
    const data = readLevel1(page(`<div id="corePrice_feature_div">${price("$38.99")}</div>`), url);
    assert.deepEqual([data.title, data.price, data.currency, data.storeName], ["Figura de acción", 38.99, "USD", "Amazon"]);
  });
  it("si el producto no tiene precio, no toma el de otro producto de la página", () => {
    const data = readLevel1(page(`<div id="rightCol">No disponible</div><div id="sims">${price("$5.00")}</div>`), url);
    assert.equal(data.price, undefined);
  });
  it("una pantalla de verificación es un bloqueo, no una página sin precio", () => {
    const isBlocked = (error: unknown) => error instanceof FetchError && error.status === 403;
    assert.throws(() => readLevel1("<html><body>Enter the characters you see below</body></html>", url), isBlocked);
    assert.throws(() => readLevel1("<html></html>", "https://www.mercadolibre.com.ar/gz/account-verification?go=x"), isBlocked);
  });
  it("una tienda común con Cloudflare y precio se lee igual", () => {
    const html = '<html><head><meta property="og:title" content="Taza"><meta property="product:price:amount" content="10"><meta property="product:price:currency" content="USD"><script src="/cdn-cgi/challenge-platform/x.js"></script></head></html>';
    assert.equal(readLevel1(html, "https://tienda.example/taza").price, 10);
  });
});

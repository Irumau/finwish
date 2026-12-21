import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { decodeDataImage, isDataImage, productImagePath } from "./product-image";

describe("product-image", () => {
  it("decodifica imágenes raster", () => {
    const out = decodeDataImage("data:image/webp;base64,AAEC");
    assert.equal(out?.contentType, "image/webp");
    assert.deepEqual([...(out?.bytes ?? [])], [0, 1, 2]);
  });
  it("rechaza SVG, otros tipos y basura", () => {
    assert.equal(decodeDataImage("data:image/svg+xml;base64,AAEC"), null);
    assert.equal(decodeDataImage("data:text/html;base64,AAEC"), null);
    assert.equal(decodeDataImage("https://x.com/a.jpg"), null);
    assert.equal(decodeDataImage("data:image/png;base64,@@"), null);
  });
  it("detecta data URIs y arma la ruta", () => {
    assert.equal(isDataImage("data:image/png;base64,AA"), true);
    assert.equal(isDataImage("https://x.com/a.png"), false);
    assert.equal(isDataImage(null), false);
    assert.equal(productImagePath("abc"), "/api/v1/products/abc/image");
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { acceptImage, MAX_DATA_IMAGE_LENGTH } from "./image";

describe("acceptImage", () => {
  it("acepta URL http(s)", () => {
    assert.equal(acceptImage("https://img.example.com/a.jpg"), "https://img.example.com/a.jpg");
    assert.equal(acceptImage("http://img.example.com/a.jpg"), "http://img.example.com/a.jpg");
  });
  it("acepta imágenes raster incrustadas", () => {
    for (const type of ["webp", "png", "jpeg"]) {
      const uri = `data:image/${type};base64,UklGRuwlAABXRUJQ+/==`;
      assert.equal(acceptImage(uri), uri);
    }
  });
  it("descarta SVG, otros tipos y esquemas peligrosos", () => {
    assert.equal(acceptImage("data:image/svg+xml;base64,PHN2Zz48L3N2Zz4="), undefined);
    assert.equal(acceptImage("data:text/html;base64,PGgxPg=="), undefined);
    assert.equal(acceptImage("javascript:alert(1)"), undefined);
    assert.equal(acceptImage("ftp://x.com/a.jpg"), undefined);
  });
  it("descarta base64 inválido, vacío o demasiado grande", () => {
    assert.equal(acceptImage("data:image/webp;base64,"), undefined);
    assert.equal(acceptImage("data:image/webp;base64,@@@"), undefined);
    assert.equal(acceptImage(`data:image/webp;base64,${"A".repeat(MAX_DATA_IMAGE_LENGTH)}`), undefined);
  });
  it("descarta lo que no es texto", () => {
    assert.equal(acceptImage(undefined), undefined);
    assert.equal(acceptImage(42), undefined);
    assert.equal(acceptImage(""), undefined);
  });
});

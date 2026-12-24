import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { parseProductPage } from "../scrapers/site-extractors";
import { FetchError } from "./safe-fetch";
import { withTimeLimit } from "./time-limit";

describe("withTimeLimit", () => {
  it("devuelve el resultado y deja pasar los errores propios", () => {
    assert.deepEqual(withTimeLimit(() => ({ a: 1 })), { a: 1 });
    assert.throws(() => withTimeLimit(() => { throw new TypeError("x"); }), TypeError);
  });
  it("corta una página con miles de etiquetas anidadas", () => {
    const started = Date.now();
    assert.throws(
      () => withTimeLimit(() => parseProductPage("<div>".repeat(300_000), "https://x.com/p"), 500),
      (error: unknown) => error instanceof FetchError && !error.transient,
    );
    assert.ok(Date.now() - started < 5_000);
  });
  it("una recursión sin fondo es un error de esa página, que no se reintenta", () => {
    const offers = `${'{"offers":'.repeat(100_000)}1${"}".repeat(100_000)}`;
    const html = `<script type="application/ld+json">{"@type":"Product","name":"x","offers":${offers}}</script>`;
    assert.throws(() => withTimeLimit(() => parseProductPage(html, "https://x.com/p")), FetchError);
  });
});

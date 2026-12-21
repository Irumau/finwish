// Pruebas del adaptador de Bright Data y del parser de precios. Sin red: `fetch` se simula.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { BrightDataProvider } from "./brightdata.provider";
import { parseLocalizedNumber, parsePriceText } from "./price-text";

// ------------------------------------------------------------ price-text
describe("parseLocalizedNumber", () => {
  const cases: Array<[string, number]> = [
    ["6.99", 6.99],
    ["1,209.00", 1209],
    ["1.299,00", 1299],
    ["12,99", 12.99],
    ["129.999", 129999], // formato latino: punto de miles
    ["1.299", 1299],
    ["1,299", 1299],
    ["1.200.000", 1_200_000],
    ["1,200,000", 1_200_000],
    ["0.123", 0.12], // decimal, no miles
    ["99", 99],
    ["1 299,50", 1299.5],
  ];
  for (const [input, expected] of cases) {
    it(`"${input}" -> ${expected}`, () => assert.equal(parseLocalizedNumber(input), expected));
  }
  it("texto no numérico o cero -> null", () => {
    assert.equal(parseLocalizedNumber("abc"), null);
    assert.equal(parseLocalizedNumber("0"), null);
  });
});

describe("parsePriceText", () => {
  it("'$' suelto usa la moneda local del mercado", () => {
    assert.deepEqual(parsePriceText("$6.99", "USD"), { price: 6.99, currency: "USD" });
    assert.deepEqual(parsePriceText("$ 129.999", "ARS"), { price: 129999, currency: "ARS" });
    assert.deepEqual(parsePriceText("$1.299.990", "COP"), { price: 1299990, currency: "COP" });
  });
  it("detecta monedas explícitas", () => {
    assert.deepEqual(parsePriceText("US$ 99,90", "ARS"), { price: 99.9, currency: "USD" });
    assert.deepEqual(parsePriceText("€1.299,00", "ARS"), { price: 1299, currency: "EUR" });
    assert.deepEqual(parsePriceText("R$ 1.299,90", "ARS"), { price: 1299.9, currency: "BRL" });
    assert.deepEqual(parsePriceText("£45.50", "ARS"), { price: 45.5, currency: "GBP" });
    assert.deepEqual(parsePriceText("MX$ 2,499.00", "ARS"), { price: 2499, currency: "MXN" });
    assert.deepEqual(parsePriceText("CAD 25.00", "USD"), { price: 25, currency: "CAD" });
  });
  it("descarta rangos, símbolos desconocidos, vacíos y no-texto", () => {
    assert.equal(parsePriceText("$5 - $9", "USD"), null);
    assert.equal(parsePriceText("¥1,200", "USD"), null);
    assert.equal(parsePriceText("1299", "USD"), null); // sin símbolo: no se adivina la moneda
    assert.equal(parsePriceText("", "USD"), null);
    assert.equal(parsePriceText(undefined, "USD"), null);
    assert.equal(parsePriceText(1299, "USD"), null);
  });
});

// ------------------------------------------------------------- provider
const item = (over: Record<string, unknown> = {}) => ({
  title: "Auriculares Pro XZ",
  price: "$ 129.999",
  shop: "tienda-uno.com.ar",
  link: "https://tienda-uno.com.ar/p/1",
  image: "https://img.example.com/1.jpg",
  ...over,
});

/** fetch falso: registra la petición y responde lo que se le diga. */
function fakeFetch(respond: () => Response | Promise<Response>) {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fn = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return respond();
  }) as typeof fetch;
  return { fn, calls };
}
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

const make = (fetchFn: typeof fetch) => new BrightDataProvider({ apiKey: "SECRET-KEY", zone: "serp_zone", fetchFn });
const signal = () => new AbortController().signal;
const q = { query: "auriculares pro xz", country: "AR" };

describe("BrightDataProvider", () => {
  it("soporta solo los mercados conocidos", () => {
    const p = make(fakeFetch(() => json({})).fn);
    assert.equal(p.supports("AR"), true);
    assert.equal(p.supports("JP"), false);
  });

  it("arma la petición REST como indica la documentación", async () => {
    const { fn, calls } = fakeFetch(() => json({ shopping: [item()] }));
    await make(fn).search(q, signal());

    const call = calls[0]!;
    assert.equal(call.url, "https://api.brightdata.com/request");
    assert.equal(call.init.method, "POST");
    const headers = call.init.headers as Record<string, string>;
    assert.equal(headers.Authorization, "Bearer SECRET-KEY");

    const body = JSON.parse(String(call.init.body));
    assert.equal(body.zone, "serp_zone");
    assert.equal(body.format, "raw");
    const target = new URL(body.url);
    assert.equal(target.hostname, "www.google.com");
    assert.equal(target.searchParams.get("q"), "auriculares pro xz");
    assert.equal(target.searchParams.get("tbm"), "shop");
    assert.equal(target.searchParams.get("gl"), "ar");
    assert.equal(target.searchParams.get("hl"), "es");
    assert.equal(target.searchParams.get("brd_json"), "1");
  });

  it("con GTIN busca por el código", async () => {
    const { fn, calls } = fakeFetch(() => json({ shopping: [item()] }));
    await make(fn).search({ ...q, gtin: "0194253397052" }, signal());
    const target = new URL(JSON.parse(String(calls[0]!.init.body)).url);
    assert.equal(target.searchParams.get("q"), "0194253397052");
  });

  it("convierte los resultados en ofertas con moneda local", async () => {
    const { fn } = fakeFetch(() => json({ shopping: [item(), item({ link: "https://otra.com/2", shop: "otra.com", price: "US$ 99,90" })] }));
    const offers = await make(fn).search(q, signal());
    assert.equal(offers.length, 2);
    assert.deepEqual(offers[0], {
      storeName: "tienda-uno.com.ar", title: "Auriculares Pro XZ", url: "https://tienda-uno.com.ar/p/1",
      price: 129999, currency: "ARS", imageUrl: "https://img.example.com/1.jpg",
    });
    assert.equal(offers[1]?.currency, "USD");
  });

  it("descarta ítems sin enlace, precio o tienda, pero conserva los buenos", async () => {
    const { fn } = fakeFetch(() => json({ shopping: [item(), item({ link: undefined }), item({ price: "consultar" }), item({ shop: "" })] }));
    assert.equal((await make(fn).search(q, signal())).length, 1);
  });

  it("si hay resultados pero ninguno trae enlace -> ERROR (no 'vacío' silencioso)", async () => {
    const { fn } = fakeFetch(() => json({ shopping: [item({ link: undefined }), item({ link: undefined })] }));
    await assert.rejects(() => make(fn).search(q, signal()), /ningún resultado/);
  });

  it("sin 'shopping' pero con 'general' = búsqueda sin resultados", async () => {
    const { fn } = fakeFetch(() => json({ general: { query: "x" } }));
    assert.deepEqual(await make(fn).search(q, signal()), []);
  });

  it("formato inesperado -> error", async () => {
    await assert.rejects(() => make(fakeFetch(() => json({ otra: 1 })).fn).search(q, signal()), /no trae la lista/);
    await assert.rejects(() => make(fakeFetch(() => json({ shopping: "x" })).fn).search(q, signal()), /no es una lista/);
    await assert.rejects(() => make(fakeFetch(() => new Response("<html>")).fn).search(q, signal()), /no es JSON/);
  });

  it("errores HTTP -> error sin filtrar la clave", async () => {
    for (const status of [401, 429, 500]) {
      await assert.rejects(
        () => make(fakeFetch(() => json({}, status)).fn).search(q, signal()),
        (e: Error) => e.message.includes(String(status)) && !e.message.includes("SECRET-KEY"),
      );
    }
  });

  it("respeta la cancelación (timeout del servicio)", async () => {
    const hanging = (async (_u: unknown, init?: RequestInit) =>
      new Promise((_r, reject) => init?.signal?.addEventListener("abort", () => reject(new Error("abortado"))))) as typeof fetch;
    const controller = new AbortController();
    const pending = make(hanging).search(q, controller.signal);
    controller.abort();
    await assert.rejects(() => pending, /abortado/);
  });

  it("exige credenciales", () => {
    assert.throws(() => new BrightDataProvider({ apiKey: "", zone: "z" }), /faltan/);
  });
});

describe("BrightDataProvider: imágenes incrustadas", () => {
  const thumb = "data:image/webp;base64,UklGRuwlAABXRUJQ";

  it("conserva la miniatura incrustada de Google Shopping", async () => {
    const { fn } = fakeFetch(() => json({ shopping: [item({ image: thumb })] }));
    const offers = await make(fn).search(q, signal());
    assert.equal(offers[0]?.imageUrl, thumb);
  });
  it("si `image` no sirve, usa `image_base64`", async () => {
    const { fn } = fakeFetch(() => json({ shopping: [item({ image: "nada", image_base64: thumb })] }));
    const offers = await make(fn).search(q, signal());
    assert.equal(offers[0]?.imageUrl, thumb);
  });
  it("descarta imágenes de tipo peligroso pero conserva la oferta", async () => {
    const { fn } = fakeFetch(() => json({ shopping: [item({ image: "data:image/svg+xml;base64,PHN2Zz4=" })] }));
    const offers = await make(fn).search(q, signal());
    assert.equal(offers.length, 1);
    assert.equal(offers[0]?.imageUrl, undefined);
  });
});

describe("BrightDataProvider: errores al leer la respuesta", () => {
  const brokenBody = () => ({ ok: true, status: 200, text: async () => { throw new Error("terminated"); } }) as unknown as Response;

  it("una descarga cortada no se informa como 'no es JSON'", async () => {
    const { fn } = fakeFetch(brokenBody);
    await assert.rejects(() => make(fn).search(q, signal()), /cortó la respuesta/);
  });
  it("si se agotó el tiempo, lo dice", async () => {
    const controller = new AbortController();
    controller.abort();
    const { fn } = fakeFetch(brokenBody);
    await assert.rejects(() => make(fn).search(q, controller.signal), /tardó demasiado/);
  });
  it("un cuerpo que no es JSON sí se informa así, con su tamaño", async () => {
    const { fn } = fakeFetch(() => new Response("<html>error</html>", { status: 200 }));
    await assert.rejects(() => make(fn).search(q, signal()), /no es JSON \(18 bytes\)/);
  });
});

import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { googleShoppingKey, isGoogleShoppingUrl, resolveShortLink } from "@finwish/shared-types";
import { hashProductUrl, hashUrl, normalizeUrl } from "./url";

describe("normalizeUrl: Amazon", () => {
  const canonical = "https://www.amazon.com/dp/B0CHHSFMRL";
  it("deja solo /dp/ASIN (el enlace real de la prueba, con idioma y seguimiento)", () => {
    const raw =
      "https://www.amazon.com/-/es/Sceptre-pulgadas-DisplayPort-Altavoces-integrados/dp/B0CHHSFMRL/?_encoding=UTF8&pd_rd_w=txTe3&content-id=amzn1.sym.aa1335cb&pf_rd_p=aa1335cb&pf_rd_r=30P4C79KF6583Q0KBRWY&pd_rd_wg=zYxPo&pd_rd_r=9d61e29b&ref_=pd_hp_d_r_btf_dealz_dotda&th=1";
    assert.equal(normalizeUrl(raw), canonical);
  });
  it("distintas formas del mismo producto dan la misma URL y el mismo hash", () => {
    const variants = [
      "https://www.amazon.com/dp/B0CHHSFMRL",
      "http://www.amazon.com/Algun-Titulo/dp/b0chhsfmrl?psc=1&ref=sr_1_3",
      "https://www.amazon.com/gp/product/B0CHHSFMRL/ref=ppx_yo_dt_b_asin_title?ie=UTF8",
    ];
    const hashes = new Set(variants.map((v) => hashUrl(normalizeUrl(v))));
    assert.equal(hashes.size, 1);
    assert.equal(normalizeUrl(variants[0]!), canonical);
  });
  it("conserva el país: amazon.com y amazon.com.mx son tiendas distintas", () => {
    assert.equal(normalizeUrl("https://www.amazon.com.mx/x/dp/B0CHHSFMRL?tag=a"), "https://www.amazon.com.mx/dp/B0CHHSFMRL");
  });
  it("una URL de Amazon sin ASIN (búsqueda, portada) sigue la regla general", () => {
    assert.equal(normalizeUrl("https://www.amazon.com/s?k=monitor&ref=nb_sb_noss"), "https://www.amazon.com/s?k=monitor");
  });
});

describe("normalizeUrl: otras tiendas", () => {
  it("Mercado Libre: descarta el query completo", () => {
    assert.equal(
      normalizeUrl("https://articulo.mercadolibre.com.ar/MLA-1234567-monitor-sceptre-_JM?searchVariation=1&position=2&tracking_id=abc#polycard"),
      "https://articulo.mercadolibre.com.ar/MLA-1234567-monitor-sceptre-_JM",
    );
  });
  it("AliExpress: deja /item/<id>.html en www", () => {
    assert.equal(
      normalizeUrl("https://es.aliexpress.com/item/1005006543210987.html?spm=a2g0o.productlist&gatewayAdapt=glo2esp"),
      "https://www.aliexpress.com/item/1005006543210987.html",
    );
  });
  it("tienda genérica: quita seguimiento, ordena, quita '/' final y credenciales, pero conserva la variante", () => {
    assert.equal(
      normalizeUrl("https://user:pass@tienda.com/productos/zapatilla/?utm_source=x&variant=123&fbclid=1&color=rojo#reviews"),
      "https://tienda.com/productos/zapatilla?color=rojo&variant=123",
    );
  });
  it("rechaza protocolos que no son http/https", () => {
    assert.throws(() => normalizeUrl("javascript:alert(1)"));
    assert.throws(() => normalizeUrl("file:///etc/passwd"));
  });

  it("Shein: deja slug + ID de producto y descarta todo el seguimiento", () => {
    const long =
      "https://arg.shein.com/Men-s-Summer-Versatile-Fashion-Contrast-Color-Minimalist-English-Letter-Print-Crew-Neck-Loose-Short-Sleeve-T-Shirt-p-494505280.html?imgRatio=3-4&detailBusinessFrom=0-1_494505280%7C0-2&mallCode=1&pageListType=4";
    const clean = "https://arg.shein.com/Men-s-Summer-Versatile-Fashion-Contrast-Color-Minimalist-English-Letter-Print-Crew-Neck-Loose-Short-Sleeve-T-Shirt-p-494505280.html";
    assert.equal(normalizeUrl(long), clean);
    assert.equal(normalizeUrl(`${clean}?mallCode=2`), clean);
    assert.equal(normalizeUrl(clean.replace(".html", "-cat-1738.html")), clean);
  });

  it("Temu: se reduce a goods_id y conserva el país", () => {
    const shared =
      "https://www.temu.com/ar/goods.html?_bg_fs=1&goods_id=607477772959026&share_img=https%3A%2F%2Fimg.kwcdn.com%2Fx.jpg&refer_share_id=abc&locale_override=9~es~ARS";
    const clean = "https://www.temu.com/ar/goods.html?goods_id=607477772959026";
    assert.equal(normalizeUrl(shared), clean);
    assert.equal(normalizeUrl("https://www.temu.com/ar/camisa-larga-g-607477772959026.html?top_gallery_url=x"), clean);
    assert.equal(normalizeUrl(clean), clean);
  });

  it("Shein y Temu: un enlace sin ID reconocible sigue la regla general (no se rompe)", () => {
    assert.equal(normalizeUrl("https://www.temu.com/ar/"), "https://www.temu.com/ar");
    assert.equal(normalizeUrl("https://arg.shein.com/"), "https://arg.shein.com/");
  });

  it("Shein: un enlace de recomendaciones con decenas de parámetros queda en slug + ID", () => {
    const raw =
      "https://arg.shein.com/Bonvoyette-Elegant-Women-s-Square-Neck-Shell-Pattern-Backless-Dress-Cover-Up-For-Vacation-p-580192397.html?imgRatio=3-4&detailBusinessFrom=0-1_580192397%7C0-2&src_identifier=on%3DCATEGORY_RECOMMEND_COMPONENT%60cn%3DCATEGORY_RECOMMEND_COMPONENT_1%60hz%3D-%60jc%3DitemPicking_003147526%60ps%3D2_2_3&src_module=all&src_tab_page_id=page_home1797284077671&mallCode=1&pageListType=4";
    assert.equal(
      normalizeUrl(raw),
      "https://arg.shein.com/Bonvoyette-Elegant-Women-s-Square-Neck-Shell-Pattern-Backless-Dress-Cover-Up-For-Vacation-p-580192397.html",
    );
  });
});

describe("Google Shopping", () => {
  const card = (q: string, extra = "") =>
    `https://www.google.com/search?ibp=oshop&q=${q}&prds=imageDocid%3A5781928462896631924%2Ccatalogid%3A8406049283864842336%2Cproductid%3A5973650583062021889%2Cmid%3A576462898588727795&pvorigin=25&hl=es&gl=ar&shem=damc&source=sh%2Fx%2Fprdct%2Fhdr%2Fm1%2F1${extra}`;

  it("el mismo producto hallado con otra búsqueda tiene el mismo hash", () => {
    const a = hashProductUrl(card("Monitor+Xiaomi+A24i+2026"));
    const b = hashProductUrl(card("xiaomi+a24i+monitor+24", "&pvt=hg"));
    assert.equal(a, b);
  });
  it("otro catalogid es otro producto", () => {
    const other = card("x").replace("8406049283864842336", "1111111111111111111");
    assert.notEqual(hashProductUrl(card("x")), hashProductUrl(other));
  });
  it("sin catalogid usa productid", () => {
    const only = "https://www.google.com/search?ibp=oshop&q=a&prds=productid%3A5973650583062021889";
    assert.equal(googleShoppingKey(only), "google-shopping:productid:5973650583062021889");
  });
  it("una búsqueda común de Google no es una ficha", () => {
    assert.equal(isGoogleShoppingUrl("https://www.google.com/search?q=monitor"), false);
    assert.equal(googleShoppingKey("https://www.google.com/search?q=monitor"), null);
  });
  it("la URL guardada pierde el ruido de navegación pero sigue siendo abrible", () => {
    const out = normalizeUrl(card("Monitor"));
    assert.ok(out.startsWith("https://www.google.com/search?"));
    assert.ok(out.includes("prds=") && out.includes("ibp=oshop"));
    for (const noise of ["pvorigin", "shem", "source="]) assert.ok(!out.includes(noise));
  });
  it("las URL de otras tiendas conservan su hash de siempre", () => {
    const url = "https://www.amazon.com/dp/B0CHHSFMRL";
    assert.equal(hashProductUrl(url), hashUrl(normalizeUrl(url)));
  });
});

describe("enlaces cortos", () => {
  /** Tienda falsa: cada dirección redirige a la siguiente. Guarda lo que se le pidió. */
  const fake = (routes: Record<string, string | null>) => {
    const asked: string[] = [];
    const request = (async (url: string) => {
      asked.push(url);
      const to = routes[url];
      return to ? new Response(null, { status: 302, headers: { location: to } }) : new Response("x", { status: 403 });
    }) as unknown as typeof fetch;
    return { asked, request };
  };
  const short = "https://meli.la/327v1nr";
  const target = "https://www.mercadolibre.com.ar/p/MLA48992147?matt_tool=1&pdp_filters=item_id%3AMLA2513383298";
  const product = "https://www.mercadolibre.com.ar/p/MLA48992147";

  it("averigua el producto sin abrir su página", async () => {
    const { asked, request } = fake({ [short]: target });
    assert.equal(await resolveShortLink(short, request), product);
    assert.deepEqual(asked, [short]);
  });
  it("también si Mercado Libre manda primero a su verificación", async () => {
    const { request } = fake({ [short]: `https://www.mercadolibre.com.ar/gz/account-verification?go=${encodeURIComponent(target)}` });
    assert.equal(await resolveShortLink(short, request), product);
  });
  it("Amazon", async () => {
    const { request } = fake({ "https://a.co/d/abc123": "https://www.amazon.com/dp/B0CHHSFMRL?ref=x" });
    assert.equal(await resolveShortLink("https://a.co/d/abc123", request), "https://www.amazon.com/dp/B0CHHSFMRL");
  });
  it("nunca sale de las tiendas conocidas", async () => {
    for (const to of ["https://malo.com/p/MLA1", "http://169.254.169.254/p/MLA1", "https://127.0.0.1/", "https://mercadolibre.com.ar.malo.com/p/MLA1", "https://www.mercadolibre.com.ar@malo.com/p/MLA1", "https://www.mercadolibre.com.ar/gz/account-verification?go=https%3A%2F%2Fmalo.com%2Fp%2FMLA1"]) {
      const { asked, request } = fake({ [short]: to });
      assert.equal(await resolveShortLink(short, request), null, to);
      assert.ok(asked.every((url) => new URL(url).hostname === "meli.la" || new URL(url).hostname === "www.mercadolibre.com.ar"), to);
    }
  });
  it("si no redirige, da vueltas o falla, devuelve null", async () => {
    assert.equal(await resolveShortLink(short, fake({}).request), null);
    assert.equal(await resolveShortLink(short, fake({ [short]: short }).request), null);
    assert.equal(await resolveShortLink(short, (async () => { throw new Error("red"); }) as unknown as typeof fetch), null);
  });
  it("un enlace común ni se consulta", async () => {
    const { asked, request } = fake({});
    assert.equal(await resolveShortLink("https://www.mercadolibre.com.ar/x/p/MLA1", request), null);
    assert.equal(asked.length, 0);
  });
  it("la ficha de catálogo es la misma con o sin el nombre", () => {
    assert.equal(normalizeUrl("https://www.mercadolibre.com.ar/escritorio-gamer/p/MLA48992147?x=1#y"), product);
    assert.equal(normalizeUrl(product), product);
  });
});

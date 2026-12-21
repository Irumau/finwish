// Prueba REAL de Bright Data (gasta 1 crédito por corrida).
// Uso (desde la raíz del monorepo):
//   pnpm --filter @finwish/worker brightdata:try "auriculares bluetooth" AR
//   pnpm --filter @finwish/worker brightdata:try "auriculares bluetooth" AR --raw   (forma cruda de la respuesta)
// Nunca imprime la clave.
import { env } from "../config/env";
import { BrightDataProvider } from "../providers/brightdata.provider";

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const raw = process.argv.includes("--raw");
const query = args[0] ?? "auriculares bluetooth";
const country = (args[1] ?? "AR").toUpperCase();

if (!env.BRIGHTDATA_API_KEY || !env.BRIGHTDATA_SERP_ZONE) {
  throw new Error("Faltan BRIGHTDATA_API_KEY o BRIGHTDATA_SERP_ZONE en el .env");
}
console.log(`zona: ${env.BRIGHTDATA_SERP_ZONE} | país: ${country} | búsqueda: "${query}"`);

const signal = AbortSignal.timeout(20_000);

if (raw) {
  const target = new URL("https://www.google.com/search");
  target.searchParams.set("q", query);
  target.searchParams.set("tbm", "shop");
  target.searchParams.set("gl", country.toLowerCase());
  target.searchParams.set("hl", "es");
  target.searchParams.set("brd_json", "1");
  const res = await fetch("https://api.brightdata.com/request", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.BRIGHTDATA_API_KEY}` },
    body: JSON.stringify({ zone: env.BRIGHTDATA_SERP_ZONE, url: target.toString(), format: "raw" }),
    signal,
  });
  const text = await res.text();
  console.log(`HTTP ${res.status} | content-type: ${res.headers.get("content-type")} | ${text.length} bytes`);
  try {
    const json = JSON.parse(text) as Record<string, unknown>;
    console.log("claves de primer nivel:", Object.keys(json));
    const shopping = json.shopping;
    if (Array.isArray(shopping)) {
      console.log(`shopping: ${shopping.length} items. Claves del primero:`, Object.keys(shopping[0] ?? {}));
      console.log("primer item:", JSON.stringify(shopping[0], null, 2));
    }
  } catch {
    console.log("No es JSON. Primeros 400 caracteres:\n" + text.slice(0, 400));
  }
  process.exitCode = 0;
} else {

const provider = new BrightDataProvider({ apiKey: env.BRIGHTDATA_API_KEY, zone: env.BRIGHTDATA_SERP_ZONE });
const started = Date.now();
try {
  const offers = await provider.search({ query, country }, signal);
  console.log(`OK en ${Date.now() - started} ms -> ${offers.length} ofertas`);
  for (const o of offers.slice(0, 10)) {
    const photo = o.imageUrl ? (o.imageUrl.startsWith("data:") ? `incrustada ${o.imageUrl.length} car.` : "URL") : "NO";
    console.log(`- ${o.storeName} | ${o.price} ${o.currency} | foto: ${photo} | ${o.title.slice(0, 60)}\n    ${o.url.slice(0, 90)}`);
  }
} catch (e) {
  console.error("ERROR:", e instanceof Error ? e.message : e);
  process.exitCode = 1;
}
}

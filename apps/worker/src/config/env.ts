/**
 * 1) Carga el .env de la raíz del monorepo (si existe). Debe ejecutarse ANTES de importar
 *    cualquier módulo que lea process.env (como la conexión a la base): por eso index.ts
 *    importa este archivo primero. Las variables ya definidas en el sistema NO se pisan.
 */
try {
  process.loadEnvFile("../../.env"); // relativa a apps/worker, donde corre el worker
} catch {
  /* sin .env: se usan las variables del entorno del sistema */
}

if (!process.env.DATABASE_URL) {
  throw new Error("Falta la variable de entorno DATABASE_URL (ver .env.example)");
}

const isProduction = process.env.NODE_ENV === "production";
const flag = (value: string | undefined) => value === "true" || value === "1";
const positiveInt = (value: string | undefined, fallback: number) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

export const env = {
  NODE_ENV: process.env.NODE_ENV ?? "development",
  REDIS_URL: process.env.REDIS_URL ?? "redis://localhost:6379",
  // Bright Data (búsqueda de ofertas en Google Shopping). Opcionales: sin ellas el proveedor
  // simplemente no se activa. NUNCA se escriben en el código ni se muestran en logs.
  BRIGHTDATA_API_KEY: process.env.BRIGHTDATA_API_KEY ?? "",
  BRIGHTDATA_SERP_ZONE: process.env.BRIGHTDATA_SERP_ZONE ?? "",
  // Países donde se buscan ofertas (cada búsqueda en un país distinto gasta cuota). ISO-3166, separados por coma.
  OFFERS_COUNTRIES: (process.env.OFFERS_COUNTRIES ?? "AR,CO")
    .split(",")
    .map((c) => c.trim().toUpperCase())
    .filter((c) => /^[A-Z]{2}$/.test(c)),
  // Trabajos de scraping en paralelo (TRD 2.3: 10 workers).
  SCRAPER_CONCURRENCY: positiveInt(process.env.SCRAPER_CONCURRENCY, 10),
  // SOLO PARA PRUEBAS LOCALES: permite scrapear localhost / IPs privadas (la tienda falsa
  // de los scripts de prueba). En producción se ignora aunque esté definida.
  SCRAPER_ALLOW_PRIVATE_HOSTS: !isProduction && flag(process.env.SCRAPER_ALLOW_PRIVATE_HOSTS),
};

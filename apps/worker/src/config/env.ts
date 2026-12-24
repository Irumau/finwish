import { isTopic } from "../helper/wake";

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
const topic = (value: string | undefined) => {
  const name = (value ?? "").trim();
  if (name && !isTopic(name)) console.warn("[worker] HELPER_TOPIC no es válido: se ignora (crealo con `pnpm ayudante --configurar`)");
  return isTopic(name) ? name : "";
};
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
  // Tareas programadas (formato cron de 5 campos, en la zona horaria SCHEDULE_TZ).
  SCHEDULE_TZ: process.env.SCHEDULE_TZ ?? "America/Argentina/Buenos_Aires",
  PRICE_CHECK_CRON: process.env.PRICE_CHECK_CRON ?? "0 6 * * *", // revisión diaria de precios
  // Revisar los precios al arrancar si hoy todavía no se hizo: para alojamientos donde el worker se duerme a la hora del cron.
  PRICE_CHECK_ON_BOOT: flag(process.env.PRICE_CHECK_ON_BOOT),
  // Canal para despertar al ayudante de la PC (lo crea `pnpm ayudante --configurar`). Vacío = no se usa.
  HELPER_TOPIC: topic(process.env.HELPER_TOPIC),
  FX_SYNC_CRON: process.env.FX_SYNC_CRON ?? "0 */6 * * *", // tasas de cambio cada 6 horas
  RECURRING_CRON: process.env.RECURRING_CRON ?? "2 * * * *", // cada hora: el día empieza a distinta hora según la persona
  // Los re-chequeos se reparten al azar en esta ventana para no golpear una tienda de golpe.
  PRICE_CHECK_SPREAD_MINUTES: positiveInt(process.env.PRICE_CHECK_SPREAD_MINUTES, 120),
  // Scraping nivel 2 (tiendas con protección anti-robots). Playwright es gratis; el desbloqueo de
  // Bright Data es de pago: comparte el cupo mensual de créditos con las búsquedas de ofertas.
  LEVEL2_PLAYWRIGHT: process.env.LEVEL2_PLAYWRIGHT !== "false",
  LEVEL2_MAX_CONCURRENT: positiveInt(process.env.LEVEL2_MAX_CONCURRENT, 2),
  // El desbloqueo de pago se usa solo en productos NUEVOS; los re-chequeos diarios usan solo Playwright
  // (salvo que se active esto: gastaría créditos todos los días por cada producto protegido).
  LEVEL2_PAID_RECHECK: flag(process.env.LEVEL2_PAID_RECHECK),
  BRIGHTDATA_UNLOCKER_ZONE: process.env.BRIGHTDATA_UNLOCKER_ZONE ?? "",
  // Reparto del cupo gratis de 5.000 créditos/mes (búsquedas + desbloqueo): la suma debe quedar por debajo.
  // Tope de espera por proveedor en la búsqueda de ofertas. Bright Data (SERP) puede tardar más de 8 s.
  OFFERS_PROVIDER_TIMEOUT_MS: positiveInt(process.env.OFFERS_PROVIDER_TIMEOUT_MS, 25_000),
  BRIGHTDATA_SERP_MONTHLY_LIMIT: positiveInt(process.env.BRIGHTDATA_SERP_MONTHLY_LIMIT, 3000),
  BRIGHTDATA_UNLOCKER_MONTHLY_LIMIT: positiveInt(process.env.BRIGHTDATA_UNLOCKER_MONTHLY_LIMIT, 1500),
  // ScraperAPI (plan gratis: 1.000 créditos/mes; Amazon = 5 créditos por pedido). El tope se cuenta en PEDIDOS:
  // 120 pedidos = 600 créditos, y quedan 400 para pruebas manuales.
  SCRAPERAPI_KEY: process.env.SCRAPERAPI_KEY ?? "",
  SCRAPERAPI_MONTHLY_REQUESTS: positiveInt(process.env.SCRAPERAPI_MONTHLY_REQUESTS, 120),
  // Trabajos de scraping en paralelo (TRD 2.3: 10 workers).
  SCRAPER_CONCURRENCY: positiveInt(process.env.SCRAPER_CONCURRENCY, 10),
  // SOLO PARA PRUEBAS LOCALES: permite scrapear localhost / IPs privadas (la tienda falsa
  // de los scripts de prueba). En producción se ignora aunque esté definida.
  // Correo saliente (SMTP). En desarrollo apunta a Mailpit (docker compose), que atrapa los mails sin enviarlos.
  // Usuario y contraseña SMTP, si el proveedor los pide, van SOLO en el .env real.
  SMTP_HOST: process.env.SMTP_HOST ?? "localhost",
  SMTP_PORT: positiveInt(process.env.SMTP_PORT, 1025),
  SMTP_SECURE: flag(process.env.SMTP_SECURE), // true = TLS directo (puerto 465); false = STARTTLS si el servidor lo ofrece
  SMTP_USER: process.env.SMTP_USER ?? "",
  SMTP_PASS: process.env.SMTP_PASS ?? "",
  MAIL_FROM: process.env.MAIL_FROM ?? "FinWish <no-reply@finwish.local>",
  // Alternativa a SMTP para alojamientos que bloquean sus puertos (Render gratis). Con clave, se usa esta y no SMTP.
  BREVO_API_KEY: (process.env.BREVO_API_KEY ?? "").trim(),
  // Dirección pública de la web (botón "Abrir FinWish" de los correos).
  WEB_URL: process.env.WEB_URL ?? "http://localhost:5174",
  SCRAPER_ALLOW_PRIVATE_HOSTS: !isProduction && flag(process.env.SCRAPER_ALLOW_PRIVATE_HOSTS),
};

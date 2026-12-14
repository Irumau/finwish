// Corre el job de ofertas relacionadas sobre UN producto, sin pasar por la cola ni por el scraping.
// Sirve para probar el flujo cuando la tienda bloquea el scraper (Amazon, etc.).
// Requisito: el producto debe estar COMPLETED con título, precio y moneda, y estar en la wishlist
// de un usuario con país habilitado (OFFERS_COUNTRIES).
// Uso (raíz del monorepo):  pnpm --filter @finwish/worker related:run <productId>
import "../config/env"; // primero: carga el .env
import type { Job } from "bullmq";
import type { RelatedProductsJobData } from "@finwish/shared-types";
import { pool } from "@finwish/database";
import { processRelatedProducts } from "../jobs/related-products.job";
import { redis } from "../config/redis-client";

const productId = process.argv[2];
if (!productId || !/^[0-9a-f-]{36}$/i.test(productId)) {
  console.error("Uso: pnpm --filter @finwish/worker related:run <productId (uuid)>");
  process.exitCode = 1;
} else {
  try {
    const fakeJob = { data: { productId, recentlyViewed: true } } as Job<RelatedProductsJobData>;
    console.log("resultado:", await processRelatedProducts(fakeJob));
  } catch (error) {
    console.error("ERROR:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
await redis.quit();
await pool.end();

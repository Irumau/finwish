import { readdirSync, readFileSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";
import { gzipSync } from "node:zlib";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".webmanifest": "application/manifest+json",
};
const TEXT = new Set([".html", ".js", ".css", ".svg", ".webmanifest"]);

type StaticFile = { body: Buffer; gzip: Buffer | null; type: string; cache: string };

/** Lee una carpeta entera a memoria: son pocos archivos, y así ninguna dirección puede llegar a otro lugar del disco. */
export function loadFolder(folder: string, base: string): Map<string, StaticFile> {
  const files = new Map<string, StaticFile>();
  for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const full = join(entry.parentPath, entry.name);
    const path = relative(folder, full).split(sep).join("/");
    const extension = extname(entry.name);
    const body = readFileSync(full);
    files.set(`${base}${path}`, {
      body,
      gzip: TEXT.has(extension) ? gzipSync(body) : null,
      type: TYPES[extension] ?? "application/octet-stream",
      // Vite le pone una huella al nombre de lo que va en assets/: si cambia el contenido, cambia el nombre
      cache: path.startsWith("assets/") ? "public, max-age=31536000, immutable" : "no-cache",
    });
  }
  return files;
}

/**
 * Las dos webs desde la dirección de la API: gastos en "/" y la wishlist en "/wishlist". Con una sola dirección la
 * sesión compartida funciona sin un dominio propio. Cualquier otra ruta es una pantalla: la resuelve el router de cada web.
 */
export default async function webRoutes(app: FastifyInstance, options: { dist: string }) {
  const files = new Map([
    ...loadFolder(join(options.dist, "expenses"), "/"),
    ...loadFolder(join(options.dist, "wishlist"), "/wishlist/"),
  ]);

  const serve = async (request: FastifyRequest, reply: FastifyReply) => {
    const path = request.url.split("?")[0] ?? "/";
    if (path.startsWith("/api/")) return reply.code(404).send({ message: "Ruta no encontrada" });

    const inWishlist = path === "/wishlist" || path.startsWith("/wishlist/");
    // Un archivo que no existe (un .js de una versión vieja) es un 404, no una pantalla
    const file = files.get(path) ?? (extname(path) ? undefined : files.get(inWishlist ? "/wishlist/index.html" : "/index.html"));
    if (!file) return reply.code(404).send({ message: "No encontrado" });

    reply
      .type(file.type)
      .header("cache-control", file.cache)
      .header("x-content-type-options", "nosniff")
      .header("x-frame-options", "DENY")
      .header("referrer-policy", "strict-origin-when-cross-origin")
      // Es un entorno de pruebas: que los buscadores no lo muestren
      .header("x-robots-tag", "noindex")
      .header("vary", "accept-encoding");
    if (file.gzip && String(request.headers["accept-encoding"] ?? "").includes("gzip")) {
      return reply.header("content-encoding", "gzip").send(file.gzip);
    }
    return reply.send(file.body);
  };

  // Los archivos de la web no gastan el límite de pedidos de la API
  app.get("/", { config: { rateLimit: false } }, serve);
  app.get("/*", { config: { rateLimit: false } }, serve);
}

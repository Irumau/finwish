import { readdirSync, readFileSync } from "node:fs";
import { extname, join, relative, sep } from "node:path";
import { createHash } from "node:crypto";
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

/**
 * Qué puede cargar la página. Es la última barrera si alguna vez se colara código ajeno: el navegador no lo ejecuta ni
 * le deja mandar datos afuera. Los únicos externos son Google (botón de acceso y tipografías) y las fotos de las tiendas.
 */
export function contentPolicy(html: string): string {
  // El script que aplica el tema va dentro del HTML: se lo autoriza por su huella, no a cualquiera
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
    ([, code]) => `'sha256-${createHash("sha256").update(code!).digest("base64")}'`,
  );
  return [
    "default-src 'none'",
    `script-src 'self' ${[...inline, "https://accounts.google.com/gsi/client"].join(" ")}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://accounts.google.com/gsi/style",
    "font-src https://fonts.gstatic.com",
    "img-src 'self' data: https: http:",
    "connect-src 'self' https://accounts.google.com/gsi/",
    "frame-src https://accounts.google.com/gsi/",
    "manifest-src 'self'",
    "base-uri 'none'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

type StaticFile = { body: Buffer; gzip: Buffer | null; type: string; cache: string; policy: string | null };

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
      policy: extension === ".html" ? contentPolicy(body.toString()) : null,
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
      .header("x-frame-options", "DENY")
      .header("referrer-policy", "strict-origin-when-cross-origin")
      // Es un entorno de pruebas: que los buscadores no lo muestren
      .header("x-robots-tag", "noindex")
      .header("permissions-policy", "camera=(), microphone=(), geolocation=(), payment=()")
      .header("cross-origin-opener-policy", "same-origin-allow-popups") // la ventana de Google necesita responder
      .header("vary", "accept-encoding");
    if (file.policy) reply.header("content-security-policy", file.policy);
    if (file.gzip && String(request.headers["accept-encoding"] ?? "").includes("gzip")) {
      return reply.header("content-encoding", "gzip").send(file.gzip);
    }
    return reply.send(file.body);
  };

  // Los archivos de la web no gastan el límite de pedidos de la API
  app.get("/", { config: { rateLimit: false } }, serve);
  app.get("/*", { config: { rateLimit: false } }, serve);
}

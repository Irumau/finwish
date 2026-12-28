import dns from "node:dns";
import http from "node:http";
import https from "node:https";
import net from "node:net";
import axios from "axios";

/**
 * Descarga de páginas con protección contra SSRF.
 *
 * El scraper pide una URL que escribió un usuario: sin protección, alguien podría hacer que
 * el servidor consulte localhost, la red interna o el servicio de metadatos de la nube
 * (169.254.169.254). Las defensas, en capas:
 *  1. Solo http/https, sin usuario:clave en la URL y solo puertos 80 y 443.
 *  2. Se rechazan nombres locales (localhost, .local, .internal) e IPs privadas escritas a mano.
 *  3. Para los nombres de dominio, la IP se valida AL CONECTAR (función `lookup` del agente),
 *     así un dominio que apunta a una IP privada también se bloquea (y no hay carrera
 *     entre "validar" y "conectar").
 *  4. Las redirecciones se siguen a mano (máx. 3) y cada salto repite todas las validaciones.
 *  5. Límites de tiempo (10 s) y de tamaño (2 MB), y solo se acepta contenido HTML.
 */

export type FetchErrorKind = "blocked" | "http" | "network" | "content" | "too_large";

export class FetchError extends Error {
  readonly kind: FetchErrorKind;
  readonly status?: number;

  constructor(message: string, kind: FetchErrorKind, status?: number) {
    super(message);
    this.name = "FetchError";
    this.kind = kind;
    this.status = status;
  }

  /** ¿Vale la pena reintentar? Red y servidor sí; bloqueos, 4xx y contenido raro no. */
  get transient(): boolean {
    if (this.kind === "network") return true;
    if (this.kind === "http" && this.status !== undefined) {
      return this.status >= 500 || this.status === 408 || this.status === 425 || this.status === 429;
    }
    return false;
  }
}

// ---------- Rangos de IP prohibidos ----------
const blockList = new net.BlockList();
const BLOCKED_V4: Array<[string, number]> = [
  ["0.0.0.0", 8], // "esta red"
  ["10.0.0.0", 8], // privada
  ["100.64.0.0", 10], // CGNAT
  ["127.0.0.0", 8], // loopback
  ["169.254.0.0", 16], // link-local (incluye metadatos de la nube)
  ["172.16.0.0", 12], // privada
  ["192.0.0.0", 24],
  ["192.0.2.0", 24], // documentación
  ["192.168.0.0", 16], // privada
  ["198.18.0.0", 15], // pruebas de rendimiento
  ["198.51.100.0", 24], // documentación
  ["203.0.113.0", 24], // documentación
  ["224.0.0.0", 4], // multicast
  ["240.0.0.0", 4], // reservada
];
const BLOCKED_V6: Array<[string, number]> = [
  ["::", 96], // sin especificar, loopback (::1) y la forma vieja de esconder una IPv4 (::127.0.0.1)
  ["fc00::", 7], // única local
  ["fe80::", 10], // link-local
  ["ff00::", 8], // multicast
  ["2001::", 32], // Teredo
  ["2001:db8::", 32], // documentación
  ["2002::", 16], // 6to4 (puede esconder una IPv4 privada)
  ["64:ff9b::", 96], // NAT64 (idem)
];
for (const [address, prefix] of BLOCKED_V4) blockList.addSubnet(address, prefix, "ipv4");
for (const [address, prefix] of BLOCKED_V6) blockList.addSubnet(address, prefix, "ipv6");

export function isBlockedAddress(address: string): boolean {
  const family = net.isIP(address);
  if (family === 0) return true; // no es una IP válida: por precaución, se bloquea
  if (family === 4) return blockList.check(address, "ipv4");

  const lower = address.toLowerCase();
  // IPv4 "mapeada" en IPv6: se valida la IPv4 que lleva dentro
  const dotted = lower.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (dotted?.[1]) return blockList.check(dotted[1], "ipv4");
  const hex = lower.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
  if (hex?.[1] && hex[2]) {
    const a = parseInt(hex[1], 16);
    const b = parseInt(hex[2], 16);
    return blockList.check(`${a >> 8}.${a & 255}.${b >> 8}.${b & 255}`, "ipv4");
  }
  return blockList.check(address, "ipv6");
}

const BLOCK_MARK = "SSRF_BLOCKED";

/** Validación de la IP en el momento de conectar (cubre dominios que apuntan a IPs privadas). */
function makeLookup(allowPrivate: boolean): net.LookupFunction {
  return (hostname, options, callback) => {
    dns.lookup(hostname, { ...options, all: true }, (error, addresses) => {
      if (error) {
        callback(error, "", 0);
        return;
      }
      if (!allowPrivate && addresses.some((a) => isBlockedAddress(a.address))) {
        callback(new Error(`${BLOCK_MARK}: ${hostname}`) as NodeJS.ErrnoException, "", 0);
        return;
      }
      const first = addresses[0];
      if (!first) {
        callback(new Error(`Sin direcciones para ${hostname}`) as NodeJS.ErrnoException, "", 0);
        return;
      }
      if (options.all) {
        (callback as unknown as (e: null, a: dns.LookupAddress[]) => void)(null, addresses);
      } else {
        callback(null, first.address, first.family);
      }
    });
  };
}

const agents = {
  strict: {
    http: new http.Agent({ lookup: makeLookup(false) }),
    https: new https.Agent({ lookup: makeLookup(false) }),
  },
  permissive: {
    http: new http.Agent({ lookup: makeLookup(true) }),
    https: new https.Agent({ lookup: makeLookup(true) }),
  },
};

function assertAllowedUrl(url: URL, allowPrivate: boolean) {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new FetchError("Protocolo no permitido", "blocked");
  }
  if (url.username || url.password) {
    throw new FetchError("La URL no puede llevar credenciales", "blocked");
  }
  if (allowPrivate) return;

  if (url.port && url.port !== "80" && url.port !== "443") {
    throw new FetchError("Puerto no permitido", "blocked");
  }
  const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (
    host === "localhost" ||
    host.endsWith(".localhost") ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    throw new FetchError("Host local no permitido", "blocked");
  }
  // IP escrita a mano: el `lookup` del agente no se ejecuta para ellas, se valida aquí
  if (net.isIP(host) !== 0 && isBlockedAddress(host)) {
    throw new FetchError("Dirección IP no permitida", "blocked");
  }
}

function mapAxiosError(error: unknown): FetchError {
  const message = error instanceof Error ? error.message : String(error);
  const causeMessage = (error as { cause?: { message?: string } } | null)?.cause?.message ?? "";
  if (message.includes(BLOCK_MARK) || causeMessage.includes(BLOCK_MARK)) {
    return new FetchError("Destino bloqueado", "blocked");
  }
  if (message.includes("maxContentLength")) {
    return new FetchError("Respuesta demasiado grande", "too_large");
  }
  return new FetchError(`Error de red: ${message}`, "network");
}

export type FetchHtmlOptions = {
  allowPrivateHosts: boolean;
  timeoutMs?: number;
  /** Por defecto 4 MB: las páginas de Amazon pasan los 2 MB. Más no, por la memoria del servidor gratis. */
  maxBytes?: number;
  maxRedirects?: number;
  /** Preferencia que se le manda a la tienda (la moneda de Amazon). Se decide por dirección, también al redirigir. */
  cookieFor?: (url: URL) => { name: string; value: string } | null;
};

export async function fetchHtml(
  rawUrl: string,
  options: FetchHtmlOptions,
): Promise<{ html: string; finalUrl: string }> {
  const { allowPrivateHosts, timeoutMs = 10_000, maxBytes = 4_000_000, maxRedirects = 3 } = options;
  const pool = allowPrivateHosts ? agents.permissive : agents.strict;

  let current: URL;
  try {
    current = new URL(rawUrl);
  } catch {
    throw new FetchError("URL inválida", "blocked");
  }

  for (let hop = 0; hop <= maxRedirects; hop++) {
    assertAllowedUrl(current, allowPrivateHosts);

    const cookie = options.cookieFor?.(current);
    let response;
    try {
      response = await axios.get<string>(current.toString(), {
        responseType: "text",
        transformResponse: [(data: string) => data], // no intentar parsear como JSON
        maxRedirects: 0, // las redirecciones se siguen a mano
        validateStatus: () => true, // los códigos de estado los evaluamos nosotros
        timeout: timeoutMs,
        maxContentLength: maxBytes,
        maxBodyLength: maxBytes,
        httpAgent: pool.http,
        httpsAgent: pool.https,
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
          Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.8",
          "Accept-Language": "es-AR,es;q=0.9,en;q=0.8",
          ...(cookie && { Cookie: `${cookie.name}=${cookie.value}` }),
        },
      });
    } catch (error) {
      throw mapAxiosError(error);
    }

    const status = response.status;
    if (status >= 300 && status < 400) {
      const location = response.headers["location"];
      if (!location) throw new FetchError("Redirección sin destino", "http", status);
      try {
        current = new URL(String(location), current); // puede ser relativa
      } catch {
        throw new FetchError("Redirección inválida", "blocked");
      }
      continue;
    }
    if (status >= 400) {
      throw new FetchError(`El sitio respondió ${status}`, "http", status);
    }

    const contentType = String(response.headers["content-type"] ?? "").toLowerCase();
    if (!contentType.includes("html")) {
      throw new FetchError(`Contenido no HTML (${contentType || "sin tipo"})`, "content");
    }
    if (typeof response.data !== "string") {
      throw new FetchError("Respuesta no legible", "content");
    }
    return { html: response.data, finalUrl: current.toString() };
  }

  throw new FetchError("Demasiadas redirecciones", "http");
}

/**
 * Valida un destino ANTES de dárselo a algo que lo visita por su cuenta (un navegador, un servicio
 * externo): mismas reglas que `fetchHtml` (http/https, sin credenciales, puertos 80/443, sin hosts
 * locales) y además resuelve el DNS y rechaza si apunta a una dirección privada o interna.
 */
export async function assertPublicUrl(rawUrl: string, allowPrivate: boolean): Promise<void> {
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new FetchError("URL inválida", "blocked");
  }
  assertAllowedUrl(url, allowPrivate);
  if (allowPrivate) return;

  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (net.isIP(host) !== 0) return; // IP escrita a mano: ya validada arriba
  let addresses: dns.LookupAddress[];
  try {
    addresses = await dns.promises.lookup(host, { all: true });
  } catch {
    throw new FetchError(`No se pudo resolver ${host}`, "network");
  }
  if (addresses.some((a) => isBlockedAddress(a.address))) {
    throw new FetchError("Destino bloqueado", "blocked");
  }
}

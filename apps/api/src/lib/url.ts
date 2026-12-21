import { createHash } from "node:crypto";
import { normalizeProductUrl, productIdentity } from "@finwish/shared-types";

/** La normalización vive en @finwish/shared-types (la comparten API, worker y scripts de diagnóstico). */
export const normalizeUrl = normalizeProductUrl;

/** Hash que identifica al producto: para Google Shopping sale del `catalogid`, no de la búsqueda. */
export const hashProductUrl = (raw: string) => hashUrl(productIdentity(raw));

export const hashUrl = (normalized: string) =>
  createHash("sha256").update(normalized).digest("hex");

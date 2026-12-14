import { createHash } from "node:crypto";
import { normalizeProductUrl } from "@finwish/shared-types";

/** La normalización vive en @finwish/shared-types (la comparten API, worker y scripts de diagnóstico). */
export const normalizeUrl = normalizeProductUrl;

export const hashUrl = (normalized: string) =>
  createHash("sha256").update(normalized).digest("hex");

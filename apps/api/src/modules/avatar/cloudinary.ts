import { createHash, randomUUID } from "node:crypto";

export type CloudinaryAccount = { cloud: string; key: string; secret: string };

/** Lee CLOUDINARY_URL ("cloudinary://<clave>:<secreto>@<nube>"), tal como la muestra su panel. null = vacía o mal copiada. */
export function parseCloudinaryUrl(raw: string): CloudinaryAccount | null {
  const match = /^cloudinary:\/\/(\d+):([A-Za-z0-9_-]+)@([A-Za-z0-9_-]+)$/.exec(raw.trim().replace(/^CLOUDINARY_URL=/, ""));
  return match ? { key: match[1]!, secret: match[2]!, cloud: match[3]! } : null;
}

/** Firma de Cloudinary: los parámetros ordenados por nombre, con el secreto pegado al final. */
export function signParams(params: Record<string, string>, secret: string): string {
  const text = Object.keys(params).sort().map((name) => `${name}=${params[name]}`).join("&");
  return createHash("sha1").update(text + secret).digest("hex");
}

/** El error lleva solo el código de respuesta: nunca la clave, la firma ni la imagen. */
async function call(account: CloudinaryAccount, action: "upload" | "destroy", params: Record<string, string>, file: Buffer | null, request: typeof fetch) {
  const signed = { ...params, timestamp: String(Math.floor(Date.now() / 1000)) };
  const form = new FormData();
  for (const [name, value] of Object.entries(signed)) form.set(name, value);
  form.set("api_key", account.key);
  form.set("signature", signParams(signed, account.secret));
  if (file) form.set("file", new Blob([new Uint8Array(file)], { type: "image/jpeg" }), "foto.jpg");

  let response: Response;
  try {
    response = await request(`https://api.cloudinary.com/v1_1/${account.cloud}/image/${action}`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new Error("no se pudo conectar con Cloudinary");
  }
  if (!response.ok) throw new Error(`Cloudinary respondió ${response.status}`);
  return (await response.json().catch(() => null)) as Record<string, unknown> | null;
}

const FOLDER = "finwish/avatars";
const STORED = { transformation: "c_fill,h_400,q_80,w_400", format: "webp", allowed_formats: "jpg" };

/**
 * Guarda la foto. Cloudinary la dibuja de nuevo antes de guardarla, y del archivo que llegó no queda nada: es una imagen
 * nueva. Se guarda en WebP y a 400 px (se muestra a 160 como mucho): pesa unos pocos KB y no gasta una transformación
 * cada vez que se la muestra.
 */
export async function uploadAvatar(account: CloudinaryAccount, file: Buffer, request: typeof fetch = fetch): Promise<{ url: string; publicId: string }> {
  // Al azar y no el id de la persona: la dirección de la foto no tiene que decir de quién es
  const publicId = `${FOLDER}/${randomUUID()}`;
  // `asset_folder` es la carpeta que se ve en su panel: en las cuentas nuevas, las barras del id no la crean
  const saved = await call(account, "upload", { public_id: publicId, asset_folder: FOLDER, ...STORED }, file, request);
  const version = Number(saved?.version);
  if (saved?.public_id !== publicId || !Number.isSafeInteger(version) || version <= 0) {
    await deleteAvatar(account, publicId, request).catch(() => {});
    throw new Error(`Cloudinary respondió algo inesperado (${describe(saved)})`);
  }
  if (saved.format !== STORED.format) console.warn(`[avatar] Cloudinary guardó la foto en ${String(saved.format)} y no en ${STORED.format}`);
  // La dirección se arma acá y no se toma de la respuesta: así siempre es de esta cuenta y siempre pide una imagen WebP
  const url = `https://res.cloudinary.com/${account.cloud}/image/upload/v${version}/${publicId}.${STORED.format}`;
  return { url, publicId };
}

/** Resumen de una respuesta rara para el registro: qué campos vinieron, sin sus valores (entre ellos hay una firma). */
function describe(saved: Record<string, unknown> | null): string {
  if (!saved) return "sin datos";
  return `campos: ${Object.keys(saved).slice(0, 40).join(", ") || "ninguno"}; estado: ${String(saved.status ?? "-").slice(0, 40)}`;
}

export async function deleteAvatar(account: CloudinaryAccount, publicId: string, request: typeof fetch = fetch): Promise<void> {
  await call(account, "destroy", { public_id: publicId, invalidate: "true" }, null, request);
}

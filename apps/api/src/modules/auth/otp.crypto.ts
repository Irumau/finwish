import { createHmac, randomInt, timingSafeEqual } from "node:crypto";

export type OtpPurpose = "verify" | "reset" | "create" | "change";

/** Código de 6 dígitos, con ceros a la izquierda ("004217"). randomInt usa el generador criptográfico. */
export function generateOtp(): string {
  return randomInt(0, 1_000_000).toString().padStart(6, "0");
}

/**
 * HMAC del código, atado al propósito y al correo: un código de verificación no sirve para
 * recuperar contraseña ni para otra cuenta. En Redis se guarda solo este hash, nunca el código.
 */
export function hashOtp(secret: string, purpose: OtpPurpose, email: string, code: string): string {
  return createHmac("sha256", secret).update(`${purpose}:${email}:${code}`).digest("hex");
}

/** Comparación en tiempo constante (evita filtrar información por el tiempo de respuesta). */
export function safeEqualHex(a: string, b: string): boolean {
  const left = Buffer.from(a, "hex");
  const right = Buffer.from(b, "hex");
  return left.length === right.length && left.length > 0 && timingSafeEqual(left, right);
}

import { redis } from "../../config/redis";
import { env } from "../../config/env";
import { generateOtp, hashOtp, safeEqualHex, type OtpPurpose } from "./otp.crypto";

/** Vida del código, intentos permitidos por código y espera mínima entre dos envíos. */
export const OTP_TTL_MINUTES = 15;
const MAX_ATTEMPTS = 5;
const RESEND_COOLDOWN_SECONDS = 60;
/**
 * Códigos por día para una misma dirección. Sin este tope, pidiendo uno por minuto se podrían probar miles de
 * combinaciones por día (5 por código), llenarle la bandeja a alguien o agotar el cupo diario de correos.
 */
const MAX_PER_DAY = 8;

const codeKey = (purpose: OtpPurpose, email: string) => `otp:${purpose}:${email}`;
const dailyKey = (purpose: OtpPurpose, limitBy: string) => `otp_day:${purpose}:${limitBy}`;
const cooldownKey = (purpose: OtpPurpose, email: string) => `otp_cd:${purpose}:${email}`;

/**
 * Crea un código nuevo (el anterior deja de servir). Devuelve null si se pidió otro hace menos
 * de un minuto o ya se pidieron muchos hoy: así nadie puede usar el formulario para llenar de correos la bandeja de
 * otra persona. `limitBy`: a quién se le cuentan los del día (por defecto, a la dirección).
 */
export async function issueOtp(purpose: OtpPurpose, email: string, limitBy = email): Promise<string | null> {
  const free = await redis.set(cooldownKey(purpose, email), "1", "EX", RESEND_COOLDOWN_SECONDS, "NX");
  if (free !== "OK") return null;

  const today = await redis.incr(dailyKey(purpose, limitBy));
  if (today === 1) await redis.expire(dailyKey(purpose, limitBy), 24 * 3600);
  if (today > MAX_PER_DAY) return null;

  const code = generateOtp();
  const key = codeKey(purpose, email);
  await redis
    .multi()
    .del(key)
    .hset(key, { hash: hashOtp(env.JWT_ACCESS_SECRET, purpose, email, code), attempts: 0 })
    .expire(key, OTP_TTL_MINUTES * 60)
    .exec();
  return code;
}

export type OtpCheck = "ok" | "invalid" | "locked";

/**
 * Valida el código. Es de un solo uso (si acierta se borra) y tras 5 fallos el código se invalida:
 * con 1.000.000 de posibilidades, adivinarlo queda en 5 de 1.000.000 por cada código emitido.
 */
export async function checkOtp(purpose: OtpPurpose, email: string, code: string): Promise<OtpCheck> {
  const key = codeKey(purpose, email);
  const stored = await redis.hget(key, "hash");
  if (!stored) return "invalid"; // no hay código, caducó o ya se usó

  const attempts = await redis.hincrby(key, "attempts", 1);
  if (attempts > MAX_ATTEMPTS) {
    await redis.del(key);
    return "locked";
  }

  if (!safeEqualHex(stored, hashOtp(env.JWT_ACCESS_SECRET, purpose, email, code))) {
    if (attempts >= MAX_ATTEMPTS) await redis.del(key);
    return "invalid";
  }
  await redis.del(key);
  return "ok";
}

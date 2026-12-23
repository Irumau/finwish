import { createHash, randomBytes } from 'node:crypto';
import { redis } from '../../config/redis';
import { env } from '../../config/env';

/**
 * Refresh tokens "opacos" guardados en Redis.
 *
 * - El token es una cadena aleatoria sin información dentro (no es un JWT). Su validez
 *   no está en el token: está en que EXISTA en Redis. Borrarlo = revocarlo al instante.
 * - En Redis guardamos su hash SHA-256, no el token: si alguien viera la base de Redis,
 *   no podría usar los tokens guardados.
 * - Claves:
 *     refresh:<hash>          -> userId            (expira solo a los N días)
 *     refresh_grace:<hash>    -> userId            (token recién usado: sirve unos segundos más, ver rotateRefreshToken)
 *     user_refresh:<userId>   -> conjunto de hashes (para cerrar todas las sesiones de un usuario)
 */

const TTL_SECONDS = env.REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60;

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');
const tokenKey = (hash: string) => `refresh:${hash}`;
const graceKey = (hash: string) => `refresh_grace:${hash}`;
const revokedKey = (userId: string) => `refresh_revoked:${userId}`;
const userKey = (userId: string) => `user_refresh:${userId}`;

/** Cuánto sigue sirviendo un token después de usarse. Alcanza para pedidos simultáneos, no para reutilizar uno robado. */
const GRACE_SECONDS = 10;

/** Borra el token y lo deja en su margen; si ya se había usado, devuelve el del margen (o nada). */
const CONSUME = `
  local user = redis.call('GETDEL', KEYS[1])
  if user then
    redis.call('SET', KEYS[2], user, 'EX', ARGV[1])
    return user
  end
  return redis.call('GET', KEYS[2])`;

/** Crea un refresh token nuevo para el usuario y lo registra en Redis. */
export async function createRefreshToken(userId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url'); // 256 bits aleatorios
  const hash = sha256(token);

  // multi() agrupa los comandos en una transacción: se ejecutan juntos o ninguno.
  await redis
    .multi()
    .set(tokenKey(hash), userId, 'EX', TTL_SECONDS)
    .sadd(userKey(userId), hash)
    .expire(userKey(userId), TTL_SECONDS)
    .exec();

  return token;
}

/**
 * Rotación: consume el token recibido y emite uno nuevo. Devuelve null si no existe, ya se usó o caducó.
 *
 * Las dos apps (y sus pestañas) comparten la cookie: si se abren a la vez, mandan el MISMO token. Con un solo uso
 * estricto, la segunda recibiría "sesión no válida" y borraría la cookie de todas. Por eso un token recién usado
 * sigue sirviendo GRACE_SECONDS, y cada pedido recibe el suyo.
 */
export async function rotateRefreshToken(
  token: string,
): Promise<{ userId: string; newToken: string } | null> {
  const hash = sha256(token);

  // Todo en un script: si dos pedidos llegan a la vez, el segundo ve el token entero o ya en su margen, nunca un hueco.
  const userId = (await redis.eval(CONSUME, 2, tokenKey(hash), graceKey(hash), GRACE_SECONDS)) as string | null;
  if (!userId) return null;

  // srem devuelve 1 solo para el primer uso. En el margen, además, no tiene que haber habido un cierre de sesiones
  const firstUse = (await redis.srem(userKey(userId), hash)) === 1;
  if (!firstUse && (await redis.exists(revokedKey(userId)))) return null;
  return { userId, newToken: await createRefreshToken(userId) };
}

/** Revoca un solo token (cerrar sesión en este dispositivo). */
export async function revokeRefreshToken(token: string): Promise<void> {
  const hash = sha256(token);
  const userId = await redis.getdel(tokenKey(hash));
  if (userId) await redis.srem(userKey(userId), hash);
}

/** Revoca todos los tokens de un usuario (cerrar sesión en todos los dispositivos). */
export async function revokeAllUserTokens(userId: string): Promise<void> {
  const hashes = await redis.smembers(userKey(userId));
  if (hashes.length > 0) {
    await redis.del(...hashes.map(tokenKey));
  }
  await redis.multi().del(userKey(userId)).set(revokedKey(userId), '1', 'EX', GRACE_SECONDS).exec();
}

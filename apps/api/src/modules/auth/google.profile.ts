/**
 * Datos que usamos del ID token de Google, ya validados. Función pura (sin red) para poder probarla.
 * `email_verified` es obligatorio: si Google no garantiza que el correo es de esa persona, no se puede
 * usar ni para crear la cuenta ni para vincularla a una existente.
 */
export type GoogleProfile = {
  sub: string;
  email: string;
  firstName: string;
  lastName: string;
};

type Payload = {
  sub?: string | undefined;
  email?: string | undefined;
  email_verified?: boolean | undefined;
  given_name?: string | undefined;
  family_name?: string | undefined;
  name?: string | undefined;
};

export function profileFromPayload(payload: Payload | undefined): GoogleProfile | null {
  if (!payload?.sub || !payload.email || payload.email_verified !== true) return null;

  const full = (payload.name ?? "").trim();
  const [first = "", ...rest] = full.split(/\s+/);
  const firstName = (payload.given_name ?? first).trim() || "Usuario";
  const lastName = (payload.family_name ?? rest.join(" ")).trim() || "-";

  return {
    sub: payload.sub,
    email: payload.email.trim().toLowerCase(),
    firstName: firstName.slice(0, 100),
    lastName: lastName.slice(0, 100),
  };
}

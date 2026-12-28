import { z } from "zod";

const emailField = z.string().trim().toLowerCase().pipe(z.email().max(255));
const passwordField = z.string().min(8).max(128);
const currentPasswordField = z.string().min(1).max(128); // solo se exige que no esté vacía
const nameField = z.string().trim().min(1).max(100);
// Monedas que soporta la app (ISO 4217). Es la única fuente de verdad: la API valida contra
// esta lista y el frontend puede usarla para el desplegable de moneda.
export const SUPPORTED_CURRENCIES = [
  "USD",
  "EUR",
  "ARS",
  "COP",
  "CLP",
] as const;
export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number];

export const currencyField = z
  .string()
  .trim()
  .toUpperCase() // acepta "usd" y lo normaliza a "USD" antes de validar
  .pipe(z.enum(SUPPORTED_CURRENCIES, { error: "Moneda no soportada" }));
// Países soportados (ISO 3166-1 alfa-2). Moneda y país se eligen por separado.
// ES representa a la zona euro por ahora; se amplía añadiendo códigos a la lista.
export const SUPPORTED_COUNTRIES = ["US", "ES", "AR", "CO", "CL"] as const;
export type SupportedCountry = (typeof SUPPORTED_COUNTRIES)[number];

const countryField = z
  .string()
  .trim()
  .toUpperCase()
  .pipe(z.enum(SUPPORTED_COUNTRIES, { error: "País no soportado" }));

export const createUserSchema = z.object({
  email: emailField,
  password: passwordField,
  firstName: nameField,
  lastName: nameField,
  currencyCode: currencyField.optional(),
  countryCode: countryField.optional(),
});

export const updateUserSchema = createUserSchema
  .partial()
  .omit({ password: true, email: true })
  .extend({ priceAlertsEmail: z.boolean().optional() }) // avisos de baja de precio por correo
  .refine((data) => Object.keys(data).length > 0, {
    message: "Debes enviar al menos un campo para actualizar",
  }); // no se puede cambiar ni el email ni la contraseña con este endpoint. La idea es que este derivado a uno schema que solo permita cambiar la contraseña, y otro que permita cambiar el email.

export const loginUserSchema = z.object({
  email: emailField,
  password: currentPasswordField,
});

// Código de un solo uso que llega por correo: 6 dígitos.
export const otpCodeField = z
  .string()
  .trim()
  .regex(/^\d{6}$/, "El código tiene 6 dígitos");

export const verifyEmailSchema = z.object({ email: emailField, code: otpCodeField });
export const resendVerificationSchema = z.object({ email: emailField });
export const forgotPasswordSchema = z.object({ email: emailField });
export const resetPasswordSchema = z.object({
  email: emailField,
  code: otpCodeField,
  newPassword: passwordField,
});
export type VerifyEmailInput = z.infer<typeof verifyEmailSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

/** Código de error que devuelve el login (403) cuando la contraseña es correcta pero el correo no está verificado. */
export const EMAIL_NOT_VERIFIED = "EMAIL_NOT_VERIFIED";

export const changePasswordSchema = z.object({
  currentPassword: currentPasswordField,
  newPassword: passwordField,
});

/** Crear la primera contraseña (cuentas que entran solo con Google): se confirma con un código enviado al correo. */
export const createPasswordSchema = z.object({ code: otpCodeField, newPassword: passwordField });
export type CreatePasswordInput = z.infer<typeof createPasswordSchema>;

export const changeEmailSchema = z.object({
  newEmail: emailField,
  currentPassword: currentPasswordField,
});

/** Segundo paso del cambio de correo: el código que llegó a la dirección nueva. Recién acá cambia el correo. */
export const confirmEmailChangeSchema = z.object({ newEmail: emailField, code: otpCodeField });
export type ConfirmEmailChangeInput = z.infer<typeof confirmEmailChangeSchema>;

export const userSchema = createUserSchema
  .omit({ password: true })
  .extend({
    id: z.uuid(),
    emailVerified: z.boolean(),
    hasPassword: z.boolean(), // false en las cuentas que entran solo con Google (no se manda el hash, solo si existe)
    regionConfirmed: z.boolean(), // false = todavía no eligió país y moneda: tiene los de fábrica
    avatarUrl: z.url().nullable(), // foto de perfil; null = se muestran las iniciales
    priceAlertsEmail: z.boolean(), // recibe por correo las bajas de precio de sus deseos
    createdAt: z.iso.datetime().nullable(),
    updatedAt: z.iso.datetime().nullable(),
  })
  .required({ currencyCode: true, countryCode: true }); // lo que se devuelve al cliente no incluye el password

// Respuesta del login: el refresh token NO va aquí, viaja en una cookie HttpOnly.
export const loginResponseSchema = z.object({
  user: userSchema,
  accessToken: z.string(),
});

// Inicio con Google: el cliente manda el ID token (JWT firmado por Google) que le entrega el botón oficial.
export const googleLoginSchema = z.object({
  credential: z.string().min(20).max(8192),
});
export const googleLoginResponseSchema = loginResponseSchema.extend({ isNewUser: z.boolean() });
// Configuración pública que necesita la web para mostrar el botón (el ID de cliente no es secreto).
export const authConfigSchema = z.object({ googleClientId: z.string().nullable() });
export const NO_PASSWORD_CODE = "NO_PASSWORD";

export type GoogleLoginInput = z.infer<typeof googleLoginSchema>;
export type GoogleLoginResponse = z.infer<typeof googleLoginResponseSchema>;
export type AuthConfig = z.infer<typeof authConfigSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type LoginUserInput = z.infer<typeof loginUserSchema>;
export type UpdateProfileInput = z.infer<typeof updateUserSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type ChangeEmailInput = z.infer<typeof changeEmailSchema>;
export type User = z.infer<typeof userSchema>;
export type LoginResponse = z.infer<typeof loginResponseSchema>;

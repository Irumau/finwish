/** Error de una llamada al API. `status` 0 = no se pudo conectar. */
export class ApiError extends Error {
  readonly status: number;
  /** Para 400: lista de problemas de validación que manda el API ({ details: [...] }). */
  readonly details: unknown;
  /** Código estable que manda el API en algunos errores (ej. EMAIL_NOT_VERIFIED); no depende del texto. */
  readonly code: string | undefined;

  constructor(status: number, message: string, details?: unknown, code?: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
    this.code = code;
  }
}

/** Mensaje para mostrar: el del servidor si lo hay (ya viene en español); si no, `fallback`. */
export const errorMessage = (error: unknown, fallback: string): string => (error instanceof ApiError ? error.message : fallback);

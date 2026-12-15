/** Error de una llamada al API. `status` 0 = no se pudo conectar. */
export class ApiError extends Error {
  readonly status: number;
  /** Para 400: lista de problemas de validación que manda el API ({ details: [...] }). */
  readonly details: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

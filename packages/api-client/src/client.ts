import { z } from "zod";
import {
  addContributionResponseSchema,
  adoptOfferResponseSchema,
  authConfigSchema,
  availableGoalsResponseSchema,
  googleLoginResponseSchema,
  addWishlistItemResponseSchema,
  createSavingsGoalResponseSchema,
  listContributionsResponseSchema,
  offersResponseSchema,
  priceHistoryResponseSchema,
  savingsGoalResponseSchema,
  listWishlistItemsResponseSchema,
  loginResponseSchema,
  ratesResponseSchema,
  userSchema,
  wishlistItemResponseSchema,
  notificationsResponseSchema,
  type NotificationIdsInput,
  type AdoptOfferInput,
  type ChangeEmailInput,
  type ChangePasswordInput,
  type ConfirmEmailChangeInput,
  financeSummaryResponseSchema,
  listRecordsResponseSchema,
  recordCategoriesResponseSchema,
  recordResponseSchema,
  streakResponseSchema,
  budgetSettingsSchema,
  listBudgetsResponseSchema,
  type CreateBudgetInput,
  type UpdateBudgetInput,
  type UpdateBudgetSettingsInput,
  createRecurringResponseSchema,
  listRecurringResponseSchema,
  recurringResponseSchema,
  type CreateRecurringInput,
  type UpdateRecurringInput,
  type CreateContributionInput,
  type CreateRecordInput,
  type RecordView,
  type UpdateRecordInput,
  type CreatePasswordInput,
  type GoogleLoginInput,
  type CreateSavingsGoalInput,
  type CreateUserInput,
  type LoginUserInput,
  type ResetPasswordInput,
  type UpdateProfileInput,
  type UpdateSavingsGoalInput,
  type UpdateWishlistItemInput,
  type VerifyEmailInput,
  type ManualProductDataInput,
} from "@finwish/shared-types";
import { ApiError } from "./errors";

export interface ApiClientOptions {
  /** Ej: "http://localhost:3000/api/v1" */
  baseUrl: string;
  /** El access token vive en memoria (store de la app), nunca en localStorage. */
  getAccessToken: () => string | null;
  onTokenRefreshed: (accessToken: string) => void;
  /** El refresh falló: la sesión terminó y hay que volver al login. */
  onSessionExpired: () => void;
}

const refreshResponseSchema = z.object({ accessToken: z.string() });
const meResponseSchema = z.object({ user: userSchema });
const updateUserResponseSchema = z.object({ message: z.string(), user: userSchema });
const messageResponseSchema = z.object({ message: z.string() });

const deviceTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Arma la consulta de un período con la zona horaria del dispositivo. */
function periodQuery(query: Record<string, string | number | undefined>): string {
  const params = new URLSearchParams({ timeZone: deviceTimeZone() });
  for (const [key, value] of Object.entries(query)) if (value !== undefined) params.set(key, String(value));
  return params.toString();
}

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  /** Un archivo, en vez de JSON. */
  file?: Blob;
  /** false en login/registro: un 401 ahí significa "credenciales inválidas", no "token vencido". */
  auth?: boolean;
};

export function createApiClient(options: ApiClientOptions) {
  const { baseUrl } = options;

  async function send(path: string, init: RequestOptions, token: string | null): Promise<Response> {
    const headers: Record<string, string> = {};
    if (init.body !== undefined) headers["Content-Type"] = "application/json";
    if (init.file) headers["Content-Type"] = init.file.type;
    if (token) headers.Authorization = `Bearer ${token}`;
    try {
      return await fetch(`${baseUrl}${path}`, {
        method: init.method ?? "GET",
        headers,
        body: init.file ?? (init.body !== undefined ? JSON.stringify(init.body) : undefined),
        // Necesario para que el navegador envíe/reciba la cookie HttpOnly del refresh token.
        credentials: "include",
      });
    } catch {
      throw new ApiError(0, "No se pudo conectar con el servidor. Revisá tu conexión e intentá de nuevo.");
    }
  }

  // Si varias peticiones reciben 401 a la vez, se hace UN solo refresh y todas esperan el mismo resultado.
  let refreshing: Promise<string | null> | null = null;

  function refreshAccessToken(): Promise<string | null> {
    refreshing ??= (async () => {
      try {
        const res = await send("/auth/refresh", { method: "POST" }, null);
        if (!res.ok) return null;
        const { accessToken } = refreshResponseSchema.parse(await res.json());
        options.onTokenRefreshed(accessToken);
        return accessToken;
      } catch {
        return null;
      } finally {
        refreshing = null;
      }
    })();
    return refreshing;
  }

  async function toApiError(res: Response): Promise<ApiError> {
    let body: unknown;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    const data = (body ?? {}) as { message?: unknown; details?: unknown; code?: unknown };
    const message =
      typeof data.message === "string"
        ? data.message
        : res.status === 400
          ? "Hay datos que no son válidos."
          : "Algo salió mal. Intentá de nuevo en unos minutos.";
    return new ApiError(res.status, message, data.details, typeof data.code === "string" ? data.code : undefined);
  }

  /** Hace la llamada, renueva el token si hace falta y devuelve la respuesta ya validada con Zod. */
  async function request<T>(path: string, schema: z.ZodType<T>, init: RequestOptions = {}): Promise<T> {
    const res = await execute(path, init);
    if (!res.ok) throw await toApiError(res);
    const json: unknown = await res.json();
    const parsed = schema.safeParse(json);
    if (!parsed.success) {
      // El API respondió algo distinto de lo que el contrato dice: es un bug, no un error del usuario.
      console.error("Respuesta inesperada del API en", path, parsed.error.issues);
      throw new ApiError(500, "El servidor respondió algo inesperado.");
    }
    return parsed.data;
  }

  /** Para respuestas sin cuerpo (204). */
  async function requestVoid(path: string, init: RequestOptions = {}): Promise<void> {
    const res = await execute(path, init);
    if (!res.ok) throw await toApiError(res);
  }

  async function execute(path: string, init: RequestOptions): Promise<Response> {
    const useAuth = init.auth ?? true;
    let res = await send(path, init, useAuth ? options.getAccessToken() : null);
    if (res.status === 401 && useAuth) {
      const fresh = await refreshAccessToken();
      if (!fresh) {
        options.onSessionExpired();
        throw new ApiError(401, "Tu sesión expiró. Iniciá sesión de nuevo.");
      }
      res = await send(path, init, fresh);
    }
    return res;
  }

  return {
    auth: {
      login: (input: LoginUserInput) =>
        request("/auth/login", loginResponseSchema, { method: "POST", body: input, auth: false }),
      register: (input: CreateUserInput) =>
        request("/auth/register", z.unknown(), { method: "POST", body: input, auth: false }),
      /** Confirma el correo con el código de 6 dígitos que llegó por mail. */
      verifyEmail: (input: VerifyEmailInput) =>
        request("/auth/verify-email", messageResponseSchema, { method: "POST", body: input, auth: false }),
      /** Pide otro código. El API responde igual exista o no la cuenta. */
      resendVerification: (email: string) =>
        request("/auth/resend-verification", messageResponseSchema, { method: "POST", body: { email }, auth: false }),
      /** "Olvidé mi contraseña": manda un código al correo (misma respuesta exista o no la cuenta). */
      forgotPassword: (email: string) =>
        request("/auth/forgot-password", messageResponseSchema, { method: "POST", body: { email }, auth: false }),
      resetPassword: (input: ResetPasswordInput) =>
        request("/auth/reset-password", messageResponseSchema, { method: "POST", body: input, auth: false }),
      /** Si el servidor tiene configurado el inicio con Google, trae el ID de cliente (público) para el botón. */
      config: () => request("/auth/config", authConfigSchema, { auth: false }),
      /** Entra (o crea la cuenta) con el ID token que entrega el botón de Google. */
      google: (input: GoogleLoginInput) =>
        request("/auth/google", googleLoginResponseSchema, { method: "POST", body: input, auth: false }),
      logout: () => requestVoid("/auth/logout", { method: "POST", auth: false }),
      /** Pide un access token nuevo con la cookie de refresh (al abrir la app o recargar). */
      restoreSession: async () => {
        const token = await refreshAccessToken();
        if (!token) return null;
        const { user } = await request("/users/me", meResponseSchema);
        return { accessToken: token, user };
      },
    },
    currency: {
      /** Tasas de cambio (base USD) para mostrar precios en otra moneda. */
      rates: () => request("/currency/rates", ratesResponseSchema),
    },
    users: {
      /** Cambia nombre, país o moneda del usuario autenticado. */
      update: (input: UpdateProfileInput) =>
        request("/users/me", updateUserResponseSchema, { method: "PATCH", body: input }),
      /** Pone o cambia la foto de perfil (JPEG ya recortado). */
      setAvatar: (file: Blob) => request("/users/me/avatar", updateUserResponseSchema, { method: "PUT", file }),
      removeAvatar: () => request("/users/me/avatar", updateUserResponseSchema, { method: "DELETE" }),
      /** Cambia la contraseña (pide la actual). El servidor cierra todas las sesiones. */
      changePassword: (input: ChangePasswordInput) => requestVoid("/users/me/password", { method: "PUT", body: input }),
      /** Cuentas de Google sin contraseña: manda un código a su correo para crear la primera. */
      requestPasswordCode: () => requestVoid("/users/me/password/code", { method: "POST" }),
      /** Crea la primera contraseña con ese código. La sesión sigue abierta. */
      createPassword: (input: CreatePasswordInput) =>
        request("/users/me/password", updateUserResponseSchema, { method: "POST", body: input }),
      /** Pide cambiar el correo (con la contraseña): manda un código a la dirección nueva. El correo todavía no cambia. */
      changeEmail: (input: ChangeEmailInput) => requestVoid("/users/me/email", { method: "PUT", body: input }),
      /** Confirma el cambio con ese código. Cierra las demás sesiones; esta sigue abierta. */
      confirmEmailChange: (input: ConfirmEmailChangeInput) =>
        request("/users/me/email/confirm", updateUserResponseSchema, { method: "POST", body: input }),
    },
    finance: {
      /** Movimientos de un período, del más nuevo al más viejo. Los días se cortan en la hora local de la persona. */
      records: (query: { from: string; to: string; type?: RecordView["type"]; limit?: number; offset?: number }) =>
        request(`/finance/records?${periodQuery(query)}`, listRecordsResponseSchema),
      summary: (query: { from: string; to: string }) =>
        request(`/finance/summary?${periodQuery(query)}`, financeSummaryResponseSchema),
      /** Días seguidos anotando algo, en la hora local de la persona. */
      streak: () => request(`/finance/streak?${periodQuery({})}`, streakResponseSchema),
      categories: () => request("/finance/categories", recordCategoriesResponseSchema),
      create: (input: CreateRecordInput) => request("/finance/records", recordResponseSchema, { method: "POST", body: input }),
      update: (id: string, input: UpdateRecordInput) =>
        request(`/finance/records/${id}`, recordResponseSchema, { method: "PATCH", body: input }),
      remove: (id: string) => requestVoid(`/finance/records/${id}`, { method: "DELETE" }),
      /** Modo de presupuesto y reparto del modo Guía. */
      budgetSettings: () => request("/finance/budget/settings", budgetSettingsSchema),
      updateBudgetSettings: (input: UpdateBudgetSettingsInput) =>
        request("/finance/budget/settings", budgetSettingsSchema, { method: "PATCH", body: input }),
      /** Topes por categoría de este mes. */
      budgets: () => request(`/finance/budgets?${periodQuery({})}`, listBudgetsResponseSchema),
      createBudget: (input: Omit<CreateBudgetInput, "timeZone">) =>
        requestVoid("/finance/budgets", { method: "POST", body: { ...input, timeZone: deviceTimeZone() } }),
      updateBudget: (id: string, input: UpdateBudgetInput) =>
        requestVoid(`/finance/budgets/${id}?${periodQuery({})}`, { method: "PATCH", body: input }),
      removeBudget: (id: string) => requestVoid(`/finance/budgets/${id}`, { method: "DELETE" }),
      /** Movimientos que se repiten, por próxima fecha. */
      recurring: () => request("/finance/recurring", listRecurringResponseSchema),
      createRecurring: (input: Omit<CreateRecurringInput, "timeZone">) =>
        request("/finance/recurring", createRecurringResponseSchema, { method: "POST", body: { ...input, timeZone: deviceTimeZone() } }),
      updateRecurring: (id: string, input: UpdateRecurringInput) =>
        request(`/finance/recurring/${id}`, recurringResponseSchema, { method: "PATCH", body: input }),
      /** Deja de repetirse; lo ya anotado queda. */
      removeRecurring: (id: string) => requestVoid(`/finance/recurring/${id}`, { method: "DELETE" }),
    },
    goals: {
      /** Todas las metas con su progreso. */
      list: () => request("/wishlist/savings-goals", availableGoalsResponseSchema),
      /** Metas con su progreso que no están vinculadas a ningún deseo (p. ej. la de un deseo que se borró). */
      available: () => request("/wishlist/savings-goals/available", availableGoalsResponseSchema),
      create: (input: CreateSavingsGoalInput) =>
        request("/wishlist/savings-goals", createSavingsGoalResponseSchema, { method: "POST", body: input }),
      update: (id: string, input: UpdateSavingsGoalInput) =>
        request(`/wishlist/savings-goals/${id}`, savingsGoalResponseSchema, { method: "PATCH", body: input }),
      /** Borra la meta y todos sus aportes. El ítem vinculado se conserva. */
      remove: (id: string) => requestVoid(`/wishlist/savings-goals/${id}`, { method: "DELETE" }),
      contributions: (id: string) =>
        request(`/wishlist/savings-goals/${id}/contributions?limit=100`, listContributionsResponseSchema),
      addContribution: (id: string, input: CreateContributionInput) =>
        request(`/wishlist/savings-goals/${id}/contributions`, addContributionResponseSchema, { method: "POST", body: input }),
      removeContribution: (goalId: string, contributionId: string) =>
        requestVoid(`/wishlist/savings-goals/${goalId}/contributions/${contributionId}`, { method: "DELETE" }),
    },
    notifications: {
      /** Avisos de precio, del más nuevo al más viejo. */
      list: () => request("/notifications", notificationsResponseSchema),
      markRead: (input: NotificationIdsInput) => requestVoid("/notifications/read", { method: "POST", body: input }),
      /** Los saca de la bandeja. */
      dismiss: (input: NotificationIdsInput) => requestVoid("/notifications/dismiss", { method: "POST", body: input }),
    },
    wishlist: {
      list: () => request("/wishlist/items", listWishlistItemsResponseSchema),
      add: (input: { url: string }) =>
        request("/wishlist/items", addWishlistItemResponseSchema, { method: "POST", body: input }),
      remove: (id: string) => requestVoid(`/wishlist/items/${id}`, { method: "DELETE" }),
      /** Ofertas de otras tiendas para el producto, en el país del usuario. */
      offers: (id: string) => request(`/wishlist/items/${id}/offers`, offersResponseSchema),
      /** Precios del producto en el último año, en la moneda de la tienda. */
      priceHistory: (id: string) => request(`/wishlist/items/${id}/price-history`, priceHistoryResponseSchema),
      /** Se queda con una oferta de la hoja de alternativas: la agrega o reemplaza el deseo actual (conserva la meta). */
      adoptOffer: (id: string, input: AdoptOfferInput) =>
        request(`/wishlist/items/${id}/offers/adopt`, adoptOfferResponseSchema, { method: "POST", body: input }),
      /** Cambia datos del ítem; con `savingsGoalId` vincula o (con null) desvincula su meta de ahorro. */
      update: (id: string, input: UpdateWishlistItemInput) =>
        request(`/wishlist/items/${id}`, wishlistItemResponseSchema, { method: "PATCH", body: input }),
      setManualData: (id: string, input: ManualProductDataInput) =>
        request(`/wishlist/items/${id}/manual-data`, wishlistItemResponseSchema, { method: "PUT", body: input }),
      retryScrape: (id: string) =>
        request(`/wishlist/items/${id}/retry-scrape`, wishlistItemResponseSchema, { method: "POST" }),
      clearManualData: (id: string) =>
        request(`/wishlist/items/${id}/manual-data`, wishlistItemResponseSchema, { method: "DELETE" }),
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

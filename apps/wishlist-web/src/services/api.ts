import { createApiClient } from "@finwish/api-client";
import { useAuth } from "../store/auth";

/**
 * Única instancia del cliente del API para toda la app.
 * Se conecta con el store: lee el token de ahí y, si el refresh falla, cierra la sesión.
 */
export const API_BASE_URL: string = import.meta.env.VITE_API_URL ?? "http://localhost:3000/api/v1";

export const api = createApiClient({
  baseUrl: API_BASE_URL,
  getAccessToken: () => useAuth.getState().accessToken,
  onTokenRefreshed: (token) => useAuth.getState().setAccessToken(token),
  onSessionExpired: () => useAuth.getState().clear(),
});

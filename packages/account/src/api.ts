import { createApiClient } from "@finwish/api-client";
import { absolute } from "./apps";
import { useAuth } from "./store";

/**
 * Única instancia del cliente del API para toda la app.
 * Se conecta con el store: lee el token de ahí y, si el refresh falla, cierra la sesión.
 */
export const API_BASE_URL: string = absolute(import.meta.env.VITE_API_URL ?? "http://localhost:3000/api/v1");

/** El id de usuario que trae el access token. Solo para comparar: quien lo valida es el servidor. */
function subjectOf(token: string): string | null {
  try {
    const payload = (token.split(".")[1] ?? "").replace(/-/g, "+").replace(/_/g, "/");
    return (JSON.parse(atob(payload)) as { sub?: string }).sub ?? null;
  } catch {
    return null;
  }
}

export const api = createApiClient({
  baseUrl: API_BASE_URL,
  getAccessToken: () => useAuth.getState().accessToken,
  onTokenRefreshed: (token) => {
    const { user, setAccessToken } = useAuth.getState();
    // La sesión se comparte entre las dos apps y sus pestañas: si en otra se entró con otra cuenta, esta quedaría
    // mostrando a una persona con los datos de otra. Se recarga y arranca limpia con la cuenta nueva.
    if (user && subjectOf(token) !== user.id) window.location.reload();
    else setAccessToken(token);
  },
  onSessionExpired: () => useAuth.getState().clear(),
});

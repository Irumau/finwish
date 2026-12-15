import { api } from "./api";
import { useAuth } from "../store/auth";

/** Cierra la sesión: revoca el refresh token en el servidor y limpia el estado local aunque falle la red. */
export async function logout() {
  try {
    await api.auth.logout();
  } finally {
    useAuth.getState().clear();
  }
}

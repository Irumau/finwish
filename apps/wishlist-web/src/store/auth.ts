import { create } from "zustand";
import type { User } from "@finwish/shared-types";

/**
 * Estado de la sesión. El access token vive SOLO en memoria: si alguien inyectara un script,
 * no hay nada en localStorage para robar. Al recargar la página se recupera con la cookie
 * HttpOnly de refresh (ver App.tsx → restoreSession).
 */
type AuthState = {
  status: "loading" | "authenticated" | "anonymous";
  accessToken: string | null;
  user: User | null;
  /** Aviso (y correo) para la pantalla de acceso cuando la app te saca de la sesión (p. ej. al cambiar la contraseña). */
  exit: { notice: string; email?: string } | null;
  setSession: (session: { accessToken: string; user: User }) => void;
  setAccessToken: (accessToken: string) => void;
  setUser: (user: User) => void;
  clear: () => void;
  /** Cierra la sesión dejando un aviso para el login. */
  leave: (exit: { notice: string; email?: string }) => void;
  clearExit: () => void;
};

export const useAuth = create<AuthState>((set) => ({
  status: "loading",
  accessToken: null,
  user: null,
  exit: null,
  setSession: ({ accessToken, user }) => set({ status: "authenticated", accessToken, user }),
  setAccessToken: (accessToken) => set({ accessToken }),
  setUser: (user) => set({ user }),
  clear: () => set({ status: "anonymous", accessToken: null, user: null }),
  leave: (exit) => set({ status: "anonymous", accessToken: null, user: null, exit }),
  clearExit: () => set({ exit: null }),
}));

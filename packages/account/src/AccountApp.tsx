import { useEffect, type ReactNode } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Logo } from "@finwish/ui";
import { api } from "./api";
import { AppContext, type AppName } from "./apps";
import { AuthPage } from "./auth/AuthPage";
import { ForgotPasswordPage } from "./auth/ForgotPasswordPage";
import { RegionPage } from "./auth/RegionPage";
import { ResetPasswordPage } from "./auth/ResetPasswordPage";
import { VerifyEmailPage } from "./auth/VerifyEmailPage";
import { ProfilePage } from "./profile/ProfilePage";
import { useAuth } from "./store";

/**
 * Raíz de cada app: recupera la sesión y pone las pantallas de acceso y el perfil. `children` son los <Route> propios
 * de la app; solo existen con la sesión iniciada, así que ninguna pantalla tiene que protegerse sola.
 */
export function AccountApp({ app, children }: { app: AppName; children: ReactNode }) {
  const status = useAuth((s) => s.status);
  const user = useAuth((s) => s.user);
  const setSession = useAuth((s) => s.setSession);
  const clear = useAuth((s) => s.clear);
  const queryClient = useQueryClient();

  // Sin sesión no debe quedar nada del usuario anterior en la caché (otra persona podría entrar en el mismo navegador).
  useEffect(() => {
    if (status === "anonymous") queryClient.clear();
  }, [status, queryClient]);

  // Al abrir o recargar: si hay cookie de refresh válida, se recupera la sesión sin pedir login. La cookie es del
  // servidor, no de la app: quien entró en una ya está adentro en la otra.
  // El cliente agrupa llamadas simultáneas de refresh, así que el doble efecto de StrictMode
  // en desarrollo no gasta dos veces el token (que rota en cada uso).
  useEffect(() => {
    api.auth
      .restoreSession()
      .then((session) => (session ? setSession(session) : clear()))
      .catch(() => clear());
  }, [setSession, clear]);

  if (status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-bg" role="status" aria-label="Cargando">
        <Logo size={44} />
      </div>
    );
  }

  // En cualquiera de las dos apps y aunque recargue: hasta que elija, no hay otra pantalla
  if (status === "authenticated" && user && !user.regionConfirmed) return <RegionPage user={user} />;

  return (
    <AppContext value={app}>
      {status === "authenticated" ? (
        <Routes>
          {children}
          <Route path="/perfil" element={<ProfilePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      ) : (
        <Routes>
          <Route path="/login" element={<AuthPage />} />
          <Route path="/verificar" element={<VerifyEmailPage />} />
          <Route path="/olvide-mi-contrasena" element={<ForgotPasswordPage />} />
          <Route path="/nueva-contrasena" element={<ResetPasswordPage />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      )}
    </AppContext>
  );
}

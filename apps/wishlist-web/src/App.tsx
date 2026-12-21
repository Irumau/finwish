import { useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { Logo } from "./components/Logo";
import { AuthPage } from "./features/auth/AuthPage";
import { ForgotPasswordPage } from "./features/auth/ForgotPasswordPage";
import { ResetPasswordPage } from "./features/auth/ResetPasswordPage";
import { VerifyEmailPage } from "./features/auth/VerifyEmailPage";
import { ProfilePage } from "./features/profile/ProfilePage";
import { WishlistPage } from "./features/wishlist/WishlistPage";
import { api } from "./services/api";
import { useAuth } from "./store/auth";

export default function App() {
  const status = useAuth((s) => s.status);
  const setSession = useAuth((s) => s.setSession);
  const clear = useAuth((s) => s.clear);
  const queryClient = useQueryClient();

  // Sin sesión no debe quedar nada del usuario anterior en la caché (otra persona podría entrar en el mismo navegador).
  useEffect(() => {
    if (status === "anonymous") queryClient.clear();
  }, [status, queryClient]);

  // Al abrir o recargar: si hay cookie de refresh válida, se recupera la sesión sin pedir login.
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

  const signedIn = status === "authenticated";
  return (
    <Routes>
      <Route path="/login" element={signedIn ? <Navigate to="/" replace /> : <AuthPage />} />
      <Route path="/verificar" element={signedIn ? <Navigate to="/" replace /> : <VerifyEmailPage />} />
      <Route path="/olvide-mi-contrasena" element={signedIn ? <Navigate to="/" replace /> : <ForgotPasswordPage />} />
      <Route path="/nueva-contrasena" element={signedIn ? <Navigate to="/" replace /> : <ResetPasswordPage />} />
      <Route path="/" element={signedIn ? <WishlistPage /> : <Navigate to="/login" replace />} />
      <Route path="/perfil" element={signedIn ? <ProfilePage /> : <Navigate to="/login" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

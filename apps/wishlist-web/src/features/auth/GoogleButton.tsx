import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { ApiError } from "@finwish/api-client";
import { api } from "../../services/api";
import { useAuth } from "../../store/auth";

// Lo mínimo que usamos de la librería de Google Identity Services (se carga desde accounts.google.com).
type GoogleId = {
  initialize: (config: { client_id: string; callback: (response: { credential?: string }) => void }) => void;
  renderButton: (el: HTMLElement, options: Record<string, string | number>) => void;
};
declare global {
  interface Window {
    google?: { accounts: { id: GoogleId } };
  }
}

const SCRIPT_SRC = "https://accounts.google.com/gsi/client";
let scriptPromise: Promise<void> | null = null;

/** Carga el script de Google una sola vez; si falla (sin conexión, bloqueado) se puede reintentar. */
function loadGoogleScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  scriptPromise ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      scriptPromise = null;
      script.remove();
      reject(new Error("No se pudo cargar Google"));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/**
 * Botón oficial "Continuar con Google". Solo se dibuja si el servidor tiene un ID de cliente configurado.
 * Google nos entrega un ID token firmado; el servidor lo verifica (nunca confiamos en lo que diga el navegador).
 */
export function GoogleButton({
  mode,
  onError,
}: {
  mode: "login" | "register";
  onError: (message: string) => void;
}) {
  const navigate = useNavigate();
  const setSession = useAuth((s) => s.setSession);
  const holder = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);

  const { data } = useQuery({
    queryKey: ["auth", "config"],
    queryFn: () => api.auth.config(),
    staleTime: Infinity,
    retry: 1,
  });
  const clientId = data?.googleClientId ?? null;

  useEffect(() => {
    if (!clientId || !holder.current) return;
    const el = holder.current;
    let cancelled = false;
    let drawnWidth = 0;
    let timer = 0;
    let observer: ResizeObserver | undefined;

    loadGoogleScript()
      .then(() => {
        const google = window.google?.accounts.id;
        if (cancelled || !google) return;
        google.initialize({
          client_id: clientId,
          callback: async ({ credential }) => {
            if (!credential) return onError("No pudimos validar tu cuenta de Google. Probá de nuevo.");
            try {
              const session = await api.auth.google({ credential });
              setSession({ accessToken: session.accessToken, user: session.user });
              // Cuenta nueva: se la lleva al perfil para que confirme país y moneda antes de cargar nada.
              if (session.isNewUser) navigate("/perfil", { replace: true, state: { welcome: true } });
              else navigate("/", { replace: true });
            } catch (e) {
              onError(e instanceof ApiError ? e.message : "No se pudo entrar con Google.");
            }
          },
        });
        // Google dibuja el botón con un ancho fijo en px: hay que volver a dibujarlo si la tarjeta cambia
        // de ancho (girar el celular, achicar la ventana, pasar de "Entrar" a "Crear cuenta").
        // Google acepta entre 200 y 400 px; con menos de 200 px de lugar se achica lo posible y se recorta.
        const draw = () => {
          const width = Math.min(400, Math.max(200, Math.floor(el.clientWidth)));
          if (width === drawnWidth) return;
          drawnWidth = width;
          el.replaceChildren();
          google.renderButton(el, {
            type: "standard",
            theme: "outline",
            size: "large",
            shape: "pill",
            text: mode === "register" ? "signup_with" : "signin_with",
            locale: "es",
            width,
          });
        };
        draw();
        observer = new ResizeObserver(() => {
          window.clearTimeout(timer);
          timer = window.setTimeout(draw, 150);
        });
        observer.observe(el);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      observer?.disconnect();
    };
  }, [clientId, mode, navigate, onError, setSession]);

  if (!clientId) return null;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3 text-sm font-semibold text-muted" aria-hidden="true">
        <span className="h-0.5 flex-1 bg-track" />o<span className="h-0.5 flex-1 bg-track" />
      </div>
      {/* Alto fijo (44 px es el del botón de Google) para que la tarjeta no salte cuando termina de cargar. */}
      <div ref={holder} className="flex min-h-[44px] w-full min-w-0 justify-center overflow-hidden" />
      {failed ? (
        <p role="status" className="text-center text-sm text-muted">
          No se pudo cargar el acceso con Google. Revisá tu conexión o usá tu correo.
        </p>
      ) : null}
    </div>
  );
}

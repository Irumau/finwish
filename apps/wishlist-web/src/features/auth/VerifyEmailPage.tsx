import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { verifyEmailSchema } from "@finwish/shared-types";
import { ApiError } from "@finwish/api-client";
import { AuthShell, Notice } from "../../components/AuthShell";
import { CodeInput } from "../../components/CodeInput";
import { Button, Field, TextInput } from "../../components/ui";
import { useCountdown } from "../../lib/useCountdown";
import { api } from "../../services/api";

/** Estado que llega por la navegación (el correo nunca va en la URL). */
type VerifyState = { email?: string; autoSend?: boolean } | null;

const RESEND_SECONDS = 60;

export function VerifyEmailPage() {
  const navigate = useNavigate();
  const state = useLocation().state as VerifyState;
  const [email, setEmail] = useState(state?.email ?? "");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Si venimos del registro, el código acaba de salir: se arranca con la espera ya corriendo.
  const { left, restart } = useCountdown(state?.email && !state.autoSend ? RESEND_SECONDS : 0);

  async function resend(address: string) {
    setError(null);
    try {
      await api.auth.resendVerification(address);
      setInfo("Te enviamos el código. Revisá también la carpeta de spam.");
      restart(RESEND_SECONDS);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "No se pudo enviar el código.");
    }
  }

  // Llegó desde el login con el correo sin verificar: no hay código reciente, así que se manda uno.
  const autoSent = useRef(false);
  useEffect(() => {
    if (state?.autoSend && state.email && !autoSent.current) {
      autoSent.current = true;
      void resend(state.email);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setInfo(null);
    const parsed = verifyEmailSchema.safeParse({ email, code });
    if (!parsed.success) {
      setError(
        parsed.error.issues.some((i) => i.path[0] === "email")
          ? "Ingresá un correo válido."
          : "El código tiene 6 dígitos.",
      );
      return;
    }
    setBusy(true);
    try {
      await api.auth.verifyEmail(parsed.data);
      navigate("/login", {
        replace: true,
        state: { email: parsed.data.email, notice: "Correo verificado. Ya podés entrar." },
      });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "No se pudo verificar el correo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Confirmá tu correo"
      intro={
        state?.email ? (
          <>
            Te enviamos un código de 6 dígitos a <strong className="break-all text-ink">{state.email}</strong>. Vence en 15
            minutos.
          </>
        ) : (
          "Ingresá tu correo y el código de 6 dígitos que te enviamos."
        )
      }
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {!state?.email ? (
          <Field label="Correo" htmlFor="email">
            <TextInput
              id="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
        ) : null}

        <Field label="Código" htmlFor="code">
          <CodeInput id="code" value={code} onValueChange={setCode} autoFocus={Boolean(state?.email)} />
        </Field>

        {error ? <Notice tone="error">{error}</Notice> : null}
        {info ? <Notice tone="ok">{info}</Notice> : null}

        <Button type="submit" disabled={busy} className="min-h-[52px] w-full text-base">
          {busy ? "Verificando…" : "Confirmar correo"}
        </Button>
      </form>

      <div className="mt-4 flex flex-col items-center gap-1 text-sm">
        <Button
          variant="plain"
          disabled={left > 0 || !email}
          onClick={() => void resend(email)}
          className="w-full"
        >
          {left > 0 ? `Reenviar código en ${left} s` : "Reenviar código"}
        </Button>
        <Link to="/login" className="inline-flex min-h-touch items-center font-bold text-brand-link">
          Volver a entrar
        </Link>
      </div>
    </AuthShell>
  );
}

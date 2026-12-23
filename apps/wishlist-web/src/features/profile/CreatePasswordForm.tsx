import { useState, type FormEvent } from "react";
import { createPasswordSchema } from "@finwish/shared-types";
import { ApiError, errorMessage } from "@finwish/api-client";
import { Button, CodeInput, Field, fieldErrors, Notice, PasswordInput, ResendCodeButton, useCountdown } from "@finwish/ui";
import { api } from "../../services/api";
import { useAuth } from "../../store/auth";

const RESEND_SECONDS = 60; // igual que el servidor

/**
 * Primera contraseña de una cuenta que entra solo con Google. Son dos pasos: pedir un código al correo de la cuenta
 * y, con ese código, elegir la contraseña. La sesión sigue abierta y se puede seguir entrando con Google.
 */
export function CreatePasswordForm({ onDone }: { onDone: (message: string | null) => void }) {
  const email = useAuth((s) => s.user?.email);
  const setUser = useAuth((s) => s.setUser);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { left, restart } = useCountdown();

  async function sendCode() {
    setFormError(null);
    setBusy(true);
    try {
      await api.users.requestPasswordCode();
      setSent(true);
      restart(RESEND_SECONDS);
    } catch (e) {
      setFormError(errorMessage(e, "No se pudo enviar el código."));
    } finally {
      setBusy(false);
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!sent) return sendCode();
    setFormError(null);
    const parsed = createPasswordSchema.safeParse({ code, newPassword });
    if (!parsed.success) {
      setErrors(
        fieldErrors(parsed.error, (key) =>
          key === "code" ? "El código tiene 6 dígitos." : "La contraseña necesita al menos 8 caracteres.",
        ),
      );
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      setUser((await api.users.createPassword(parsed.data)).user);
      onDone("Listo, ya podés entrar también con tu correo y contraseña.");
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) setErrors({ code: e.message });
      else setFormError(errorMessage(e, "No se pudo crear la contraseña."));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <p className="break-words text-sm text-muted">
        {sent ? (
          <>
            Te enviamos un código a <strong className="text-ink">{email}</strong>. Vence en 15 minutos.
          </>
        ) : (
          <>
            Para confirmar que sos vos, te mandamos un código a <strong className="text-ink">{email}</strong>. Vas a poder seguir
            entrando con Google.
          </>
        )}
      </p>

      {sent ? (
        <>
          <Field label="Código" htmlFor="createCode" error={errors.code}>
            <CodeInput
              id="createCode"
              value={code}
              onValueChange={setCode}
              autoFocus
              aria-invalid={errors.code ? true : undefined}
              aria-describedby={errors.code ? "createCode-error" : undefined}
            />
          </Field>
          <Field label="Contraseña" htmlFor="createPassword" error={errors.newPassword}>
            <PasswordInput
              id="createPassword"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              aria-invalid={errors.newPassword ? true : undefined}
              aria-describedby={errors.newPassword ? "createPassword-error" : undefined}
            />
          </Field>
        </>
      ) : null}

      {formError ? <Notice tone="error">{formError}</Notice> : null}
      {sent ? (
        <>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Guardando…" : "Crear contraseña"}
          </Button>
          <ResendCodeButton left={left} disabled={busy} onResend={() => void sendCode()} />
        </>
      ) : (
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? "Enviando…" : "Enviarme el código"}
        </Button>
      )}
    </form>
  );
}

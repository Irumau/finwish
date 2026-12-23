import { useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { resetPasswordSchema } from "@finwish/shared-types";
import { errorMessage } from "@finwish/api-client";
import {
  AuthShell,
  Button,
  CodeInput,
  Field,
  fieldErrors,
  Notice,
  PasswordInput,
  ResendCodeButton,
  TextInput,
  useCountdown,
} from "@finwish/ui";
import { api } from "../../services/api";

type ResetState = { email?: string; sent?: boolean } | null;

const RESEND_SECONDS = 60;

export function ResetPasswordPage() {
  const navigate = useNavigate();
  const state = useLocation().state as ResetState;
  const [email, setEmail] = useState(state?.email ?? "");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { left, restart } = useCountdown(state?.sent ? RESEND_SECONDS : 0);

  async function resend() {
    setFormError(null);
    try {
      await api.auth.forgotPassword(email);
      setInfo("Si el correo está registrado, te enviamos un código nuevo.");
      restart(RESEND_SECONDS);
    } catch (e) {
      setFormError(errorMessage(e, "No se pudo enviar el código."));
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setInfo(null);
    const parsed = resetPasswordSchema.safeParse({ email, code, newPassword });
    if (!parsed.success) {
      setErrors(
        fieldErrors(parsed.error, (key) =>
          key === "email"
            ? "Ingresá un correo válido."
            : key === "code"
              ? "El código tiene 6 dígitos."
              : "La contraseña necesita al menos 8 caracteres.",
        ),
      );
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await api.auth.resetPassword(parsed.data);
      navigate("/login", {
        replace: true,
        state: { email: parsed.data.email, notice: "Contraseña actualizada. Entrá con la nueva." },
      });
    } catch (e) {
      setFormError(errorMessage(e, "No se pudo cambiar la contraseña."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="Elegí una contraseña nueva"
      intro={
        state?.sent
          ? "Si el correo está registrado, te enviamos un código de 6 dígitos. Vence en 15 minutos."
          : "Ingresá el código que te enviamos y tu contraseña nueva."
      }
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {!state?.email ? (
          <Field label="Correo" htmlFor="email" error={errors.email}>
            <TextInput
              id="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              aria-invalid={errors.email ? true : undefined}
            />
          </Field>
        ) : null}

        <Field label="Código" htmlFor="code" error={errors.code}>
          <CodeInput
            id="code"
            value={code}
            onValueChange={setCode}
            autoFocus={Boolean(state?.email)}
            aria-invalid={errors.code ? true : undefined}
          />
        </Field>

        <Field label="Contraseña nueva" htmlFor="newPassword" error={errors.newPassword}>
          <PasswordInput
            id="newPassword"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            aria-invalid={errors.newPassword ? true : undefined}
          />
        </Field>

        {formError ? <Notice tone="error">{formError}</Notice> : null}
        {info ? <Notice tone="ok">{info}</Notice> : null}

        <Button type="submit" disabled={busy} className="min-h-[52px] w-full text-base">
          {busy ? "Guardando…" : "Cambiar contraseña"}
        </Button>
      </form>

      <div className="mt-4 flex flex-col items-center gap-1 text-sm">
        <ResendCodeButton left={left} disabled={!email} onResend={() => void resend()} />
        <Link to="/login" className="inline-flex min-h-touch items-center font-bold text-brand-link">
          Volver a entrar
        </Link>
      </div>
    </AuthShell>
  );
}

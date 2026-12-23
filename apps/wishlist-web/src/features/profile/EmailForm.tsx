import { useState, type FormEvent } from "react";
import { changeEmailSchema, confirmEmailChangeSchema } from "@finwish/shared-types";
import { ApiError, errorMessage } from "@finwish/api-client";
import {
  Button,
  CodeInput,
  Field,
  fieldErrors,
  FormActions,
  Notice,
  PasswordInput,
  ResendCodeButton,
  TextInput,
  useCountdown,
} from "@finwish/ui";
import { api } from "../../services/api";
import { useAuth } from "../../store/auth";

const RESEND_SECONDS = 60; // igual que el servidor

/**
 * Cambiar el correo, en dos pasos: el correo nuevo con la contraseña actual, y después el código que llega a esa
 * dirección. El correo cambia recién con el código: si la dirección estaba mal escrita, no pasa nada.
 */
export function EmailForm({ onDone }: { onDone: (message: string | null) => void }) {
  const currentEmail = useAuth((s) => s.user?.email);
  const setUser = useAuth((s) => s.setUser);
  const [newEmail, setNewEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  /** Dirección a la que ya se mandó el código; null = todavía en el primer paso. */
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const { left, restart } = useCountdown();

  async function sendCode() {
    const parsed = changeEmailSchema.safeParse({ newEmail, currentPassword });
    if (!parsed.success) {
      setErrors(
        fieldErrors(parsed.error, (key) => (key === "newEmail" ? "Ingresá un correo válido." : "Ingresá tu contraseña actual.")),
      );
      return;
    }
    if (parsed.data.newEmail === currentEmail) {
      setErrors({ newEmail: "El correo nuevo debe ser distinto del actual." });
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      await api.users.changeEmail(parsed.data);
      setSentTo(parsed.data.newEmail);
      restart(RESEND_SECONDS);
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) setErrors({ currentPassword: e.message });
      else if (e instanceof ApiError && e.status === 409) setErrors({ newEmail: e.message });
      else setFormError(errorMessage(e, "No se pudo enviar el código."));
    } finally {
      setBusy(false);
    }
  }

  async function confirm(address: string) {
    const parsed = confirmEmailChangeSchema.safeParse({ newEmail: address, code });
    if (!parsed.success) {
      setErrors({ code: "El código tiene 6 dígitos." });
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      setUser((await api.users.confirmEmailChange(parsed.data)).user);
      onDone(`Listo, tu correo ahora es ${address}.`);
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) setErrors({ code: e.message });
      else setFormError(errorMessage(e, "No se pudo cambiar el correo."));
      setBusy(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    void (sentTo ? confirm(sentTo) : sendCode());
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {sentTo ? (
        <>
          <p className="break-words text-sm text-muted">
            Te enviamos un código a <strong className="text-ink">{sentTo}</strong>. Vence en 15 minutos. Hasta que lo ingreses, tu
            correo sigue siendo el de siempre.
          </p>
          <Field label="Código" htmlFor="emailCode" error={errors.code}>
            <CodeInput
              id="emailCode"
              value={code}
              onValueChange={setCode}
              autoFocus
              aria-invalid={errors.code ? true : undefined}
              aria-describedby={errors.code ? "emailCode-error" : undefined}
            />
          </Field>
        </>
      ) : (
        <>
          <Field label="Correo nuevo" htmlFor="newEmail" error={errors.newEmail}>
            <TextInput
              id="newEmail"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              aria-invalid={errors.newEmail ? true : undefined}
              aria-describedby={errors.newEmail ? "newEmail-error" : undefined}
            />
          </Field>
          <Field label="Tu contraseña actual" htmlFor="emailPassword" error={errors.currentPassword}>
            <PasswordInput
              id="emailPassword"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              aria-invalid={errors.currentPassword ? true : undefined}
              aria-describedby={errors.currentPassword ? "emailPassword-error" : undefined}
            />
          </Field>
          <p className="-mt-2 text-sm text-muted">
            Te mandamos un código al correo nuevo. Al confirmarlo, cerramos la sesión en tus otros dispositivos.
          </p>
        </>
      )}

      {formError ? <Notice tone="error">{formError}</Notice> : null}
      {sentTo ? (
        <>
          <Button type="submit" className="w-full" disabled={busy}>
            {busy ? "Guardando…" : "Confirmar correo"}
          </Button>
          <ResendCodeButton left={left} disabled={busy} onResend={() => void sendCode()} />
        </>
      ) : (
        <FormActions submit="Continuar" busyLabel="Enviando…" busy={busy} onCancel={() => onDone(null)} />
      )}
    </form>
  );
}

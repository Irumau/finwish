import { useState, type FormEvent } from "react";
import { changeEmailSchema } from "@finwish/shared-types";
import { ApiError } from "@finwish/api-client";
import { Notice } from "../../components/AuthShell";
import { PasswordInput } from "../../components/PasswordInput";
import { Button, Field, TextInput } from "../../components/ui";
import { api } from "../../services/api";
import { useAuth } from "../../store/auth";

/**
 * Cambiar el correo (pide la contraseña). El correo nuevo queda sin verificar y el servidor cierra todas
 * las sesiones y manda un código: al terminar se te lleva al acceso con el correo nuevo ya cargado; al entrar,
 * la app te lleva sola a confirmarlo.
 */
export function EmailForm({ onCancel }: { onCancel: () => void }) {
  const currentEmail = useAuth((s) => s.user?.email);
  const [newEmail, setNewEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const parsed = changeEmailSchema.safeParse({ newEmail, currentPassword });
    const next: Record<string, string> = {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0]);
        next[key] ??= key === "newEmail" ? "Ingresá un correo válido." : "Ingresá tu contraseña actual.";
      }
    } else if (parsed.data.newEmail === currentEmail) {
      next.newEmail = "El correo nuevo debe ser distinto del actual.";
    }
    setErrors(next);
    if (!parsed.success || Object.keys(next).length > 0) return;

    setBusy(true);
    try {
      await api.users.changeEmail(parsed.data);
      useAuth.getState().leave({
        notice: `Te enviamos un código a ${parsed.data.newEmail}. Entrá con el correo nuevo y te llevamos a confirmarlo.`,
        email: parsed.data.newEmail,
      });
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) setErrors({ currentPassword: e.message });
      else if (e instanceof ApiError && e.status === 409) setErrors({ newEmail: e.message });
      else setFormError(e instanceof ApiError ? e.message : "No se pudo cambiar el correo.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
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
        Te mandamos un código al correo nuevo para confirmarlo. Hasta entonces no vas a poder entrar, y cerramos la sesión en
        todos tus dispositivos.
      </p>

      {formError ? <Notice tone="error">{formError}</Notice> : null}
      <div className="grid grid-cols-2 gap-3">
        <Button variant="plain" disabled={busy} onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? "Guardando…" : "Cambiar correo"}
        </Button>
      </div>
    </form>
  );
}

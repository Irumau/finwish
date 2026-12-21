import { useState, type FormEvent } from "react";
import { changePasswordSchema } from "@finwish/shared-types";
import { ApiError } from "@finwish/api-client";
import { Notice } from "../../components/AuthShell";
import { PasswordInput } from "../../components/PasswordInput";
import { Button, Field } from "../../components/ui";
import { api } from "../../services/api";
import { useAuth } from "../../store/auth";

/**
 * Cambiar la contraseña (pide la actual). El servidor cierra todas las sesiones al cambiarla,
 * así que al terminar se te lleva al acceso con un aviso para que entres con la nueva.
 */
export function PasswordForm({ onCancel }: { onCancel: () => void }) {
  const email = useAuth((s) => s.user?.email);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [repeat, setRepeat] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const next: Record<string, string> = {};
    const parsed = changePasswordSchema.safeParse({ currentPassword, newPassword });
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0]);
        next[key] ??= key === "currentPassword" ? "Ingresá tu contraseña actual." : "La contraseña necesita al menos 8 caracteres.";
      }
    }
    if (!next.newPassword && newPassword === currentPassword) next.newPassword = "La nueva contraseña debe ser distinta de la actual.";
    if (!next.newPassword && repeat !== newPassword) next.repeat = "Las contraseñas no coinciden.";
    setErrors(next);
    if (!parsed.success || Object.keys(next).length > 0) return;

    setBusy(true);
    try {
      await api.users.changePassword(parsed.data);
      useAuth.getState().leave({
        notice: "Cambiaste tu contraseña y cerramos tus sesiones. Entrá con la nueva.",
        ...(email ? { email } : {}),
      });
    } catch (e) {
      if (e instanceof ApiError && e.status === 403) setErrors({ currentPassword: e.message });
      else setFormError(e instanceof ApiError ? e.message : "No se pudo cambiar la contraseña.");
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <Field label="Contraseña actual" htmlFor="currentPassword" error={errors.currentPassword}>
        <PasswordInput
          id="currentPassword"
          autoComplete="current-password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          aria-invalid={errors.currentPassword ? true : undefined}
          aria-describedby={errors.currentPassword ? "currentPassword-error" : undefined}
        />
      </Field>
      <Field label="Contraseña nueva" htmlFor="newPassword" error={errors.newPassword}>
        <PasswordInput
          id="newPassword"
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          aria-invalid={errors.newPassword ? true : undefined}
          aria-describedby={errors.newPassword ? "newPassword-error" : undefined}
        />
      </Field>
      <Field label="Repetí la contraseña nueva" htmlFor="repeatPassword" error={errors.repeat}>
        <PasswordInput
          id="repeatPassword"
          autoComplete="new-password"
          value={repeat}
          onChange={(e) => setRepeat(e.target.value)}
          aria-invalid={errors.repeat ? true : undefined}
          aria-describedby={errors.repeat ? "repeatPassword-error" : undefined}
        />
      </Field>
      <p className="-mt-2 text-sm text-muted">Al cambiarla cerramos la sesión en todos tus dispositivos y vas a entrar de nuevo.</p>

      {formError ? <Notice tone="error">{formError}</Notice> : null}
      <div className="grid grid-cols-2 gap-3">
        <Button variant="plain" disabled={busy} onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? "Guardando…" : "Guardar"}
        </Button>
      </div>
    </form>
  );
}

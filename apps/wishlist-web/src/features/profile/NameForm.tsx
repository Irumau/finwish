import { useState, type FormEvent } from "react";
import { updateUserSchema } from "@finwish/shared-types";
import { errorMessage } from "@finwish/api-client";
import { Field, fieldErrors, FormActions, Notice, TextInput } from "@finwish/ui";
import { api } from "../../services/api";
import { useAuth } from "../../store/auth";

/** Cambiar nombre y apellido. Solo se manda lo que cambió. */
export function NameForm({ onDone }: { onDone: (message: string | null) => void }) {
  const user = useAuth((s) => s.user);
  const setUser = useAuth((s) => s.setUser);
  const [firstName, setFirstName] = useState(user?.firstName ?? "");
  const [lastName, setLastName] = useState(user?.lastName ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!user) return null;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!user) return;
    setFormError(null);
    const changes = {
      ...(firstName.trim() !== user.firstName ? { firstName } : {}),
      ...(lastName.trim() !== user.lastName ? { lastName } : {}),
    };
    if (Object.keys(changes).length === 0) return onDone(null);

    const parsed = updateUserSchema.safeParse(changes);
    if (!parsed.success) {
      setErrors(
        fieldErrors(parsed.error, (key) => {
          const first = key === "firstName";
          if ((first ? firstName : lastName).trim() !== "") return "Usá hasta 100 caracteres.";
          return first ? "Ingresá tu nombre." : "Ingresá tu apellido.";
        }),
      );
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const result = await api.users.update(parsed.data);
      setUser(result.user);
      onDone("Listo, guardamos tu nombre.");
    } catch (e) {
      setFormError(errorMessage(e, "No se pudo guardar el nombre."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <Field label="Nombre" htmlFor="firstName" error={errors.firstName}>
        <TextInput
          id="firstName"
          autoComplete="given-name"
          value={firstName}
          onChange={(e) => setFirstName(e.target.value)}
          aria-invalid={errors.firstName ? true : undefined}
          aria-describedby={errors.firstName ? "firstName-error" : undefined}
        />
      </Field>
      <Field label="Apellido" htmlFor="lastName" error={errors.lastName}>
        <TextInput
          id="lastName"
          autoComplete="family-name"
          value={lastName}
          onChange={(e) => setLastName(e.target.value)}
          aria-invalid={errors.lastName ? true : undefined}
          aria-describedby={errors.lastName ? "lastName-error" : undefined}
        />
      </Field>
      {formError ? <Notice tone="error">{formError}</Notice> : null}
      <FormActions submit="Guardar" busy={busy} onCancel={() => onDone(null)} />
    </form>
  );
}

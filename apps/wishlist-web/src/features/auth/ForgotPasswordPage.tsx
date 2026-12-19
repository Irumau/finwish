import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { forgotPasswordSchema } from "@finwish/shared-types";
import { ApiError } from "@finwish/api-client";
import { AuthShell, Notice } from "../../components/AuthShell";
import { Button, Field, TextInput } from "../../components/ui";
import { api } from "../../services/api";

export function ForgotPasswordPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const parsed = forgotPasswordSchema.safeParse({ email });
    if (!parsed.success) {
      setError("Ingresá un correo válido.");
      return;
    }
    setBusy(true);
    try {
      await api.auth.forgotPassword(parsed.data.email);
      // Se avanza siempre igual: la pantalla no revela si ese correo tiene cuenta.
      navigate("/nueva-contrasena", { state: { email: parsed.data.email, sent: true } });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "No se pudo enviar el código.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthShell
      title="¿Olvidaste tu contraseña?"
      intro="Ingresá tu correo y te mandamos un código para elegir una contraseña nueva."
    >
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field label="Correo" htmlFor="email">
          <TextInput
            id="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            spellCheck={false}
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>

        {error ? <Notice tone="error">{error}</Notice> : null}

        <Button type="submit" disabled={busy} className="min-h-[52px] w-full text-base">
          {busy ? "Enviando…" : "Enviar código"}
        </Button>
      </form>

      <div className="mt-4 flex justify-center">
        <Link to="/login" className="inline-flex min-h-touch items-center font-bold text-brand-link">
          Volver a entrar
        </Link>
      </div>
    </AuthShell>
  );
}

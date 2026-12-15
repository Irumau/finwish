import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  SUPPORTED_CURRENCIES,
  SUPPORTED_COUNTRIES,
  createUserSchema,
  loginUserSchema,
} from "@finwish/shared-types";
import { ApiError } from "@finwish/api-client";
import { Button, Field, Select, TextInput } from "../../components/ui";
import { Logo } from "../../components/Logo";
import { api } from "../../services/api";
import { useAuth } from "../../store/auth";

type Mode = "login" | "register";

const COUNTRY_NAMES: Record<string, string> = {
  US: "Estados Unidos",
  ES: "España",
  AR: "Argentina",
  CO: "Colombia",
  CL: "Chile",
};

// Los mensajes de Zod vienen en inglés; al usuario se le muestra un texto claro por campo.
const FIELD_MESSAGES: Record<string, string> = {
  email: "Ingresá un correo válido.",
  password: "La contraseña necesita al menos 8 caracteres.",
  firstName: "Completá tu nombre.",
  lastName: "Completá tu apellido.",
};

export function AuthPage() {
  const navigate = useNavigate();
  const setSession = useAuth((s) => s.setSession);
  const [mode, setMode] = useState<Mode>("login");
  const [values, setValues] = useState({
    email: "",
    password: "",
    firstName: "",
    lastName: "",
    currencyCode: "ARS",
    countryCode: "AR",
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const set = (key: keyof typeof values) => (value: string) => setValues((v) => ({ ...v, [key]: value }));

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setFieldErrors({});

    // El mismo schema que usa el API valida el formulario antes de enviar nada.
    const result =
      mode === "login"
        ? loginUserSchema.safeParse({ email: values.email, password: values.password })
        : createUserSchema.safeParse(values);

    if (!result.success) {
      const errors: Record<string, string> = {};
      for (const issue of result.error.issues) {
        const key = String(issue.path[0]);
        errors[key] ??= FIELD_MESSAGES[key] ?? "Revisá este campo.";
      }
      setFieldErrors(errors);
      return;
    }

    setBusy(true);
    try {
      if (mode === "register") {
        await api.auth.register(createUserSchema.parse(values));
      }
      const session = await api.auth.login(
        loginUserSchema.parse({ email: values.email, password: values.password }),
      );
      setSession({ accessToken: session.accessToken, user: session.user });
      navigate("/", { replace: true });
    } catch (e) {
      setFormError(e instanceof ApiError ? e.message : "No se pudo completar la acción.");
    } finally {
      setBusy(false);
    }
  }

  const err = (key: string) => fieldErrors[key];
  const invalid = (key: string) => (fieldErrors[key] ? true : undefined);
  const described = (key: string) => (fieldErrors[key] ? `${key}-error` : undefined);

  return (
    <div className="flex min-h-screen flex-col items-center bg-bg px-5 py-10">
      <Logo size={44} />
      <div className="mt-8 w-full max-w-md rounded-card border-pop border-outline bg-surface p-6 shadow-pop">
        <h1 className="font-display text-2xl font-extrabold text-ink">
          {mode === "login" ? "Entrá a tu cuenta" : "Creá tu cuenta"}
        </h1>

        <form onSubmit={onSubmit} noValidate className="mt-5 flex flex-col gap-4">
          {mode === "register" ? (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Nombre" htmlFor="firstName" error={err("firstName")}>
                <TextInput
                  id="firstName"
                  autoComplete="given-name"
                  value={values.firstName}
                  onChange={(e) => set("firstName")(e.target.value)}
                  aria-invalid={invalid("firstName")}
                  aria-describedby={described("firstName")}
                />
              </Field>
              <Field label="Apellido" htmlFor="lastName" error={err("lastName")}>
                <TextInput
                  id="lastName"
                  autoComplete="family-name"
                  value={values.lastName}
                  onChange={(e) => set("lastName")(e.target.value)}
                  aria-invalid={invalid("lastName")}
                  aria-describedby={described("lastName")}
                />
              </Field>
            </div>
          ) : null}

          <Field label="Correo" htmlFor="email" error={err("email")}>
            <TextInput
              id="email"
              type="email"
              autoComplete="email"
              value={values.email}
              onChange={(e) => set("email")(e.target.value)}
              aria-invalid={invalid("email")}
              aria-describedby={described("email")}
            />
          </Field>

          <Field label="Contraseña" htmlFor="password" error={err("password")}>
            <TextInput
              id="password"
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              value={values.password}
              onChange={(e) => set("password")(e.target.value)}
              aria-invalid={invalid("password")}
              aria-describedby={described("password")}
            />
          </Field>

          {mode === "register" ? (
            <div className="grid grid-cols-2 gap-3">
              <Field label="País" htmlFor="countryCode">
                <Select id="countryCode" value={values.countryCode} onChange={(e) => set("countryCode")(e.target.value)}>
                  {SUPPORTED_COUNTRIES.map((code) => (
                    <option key={code} value={code}>
                      {COUNTRY_NAMES[code] ?? code}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Moneda" htmlFor="currencyCode">
                <Select id="currencyCode" value={values.currencyCode} onChange={(e) => set("currencyCode")(e.target.value)}>
                  {SUPPORTED_CURRENCIES.map((code) => (
                    <option key={code} value={code}>
                      {code}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          ) : null}

          {formError ? (
            <p role="alert" className="rounded-chip border-pop border-outline bg-semaphore-red px-3 py-2 font-semibold text-on-pink">
              {formError}
            </p>
          ) : null}

          <Button type="submit" disabled={busy}>
            {busy ? "Un momento…" : mode === "login" ? "Entrar" : "Crear cuenta"}
          </Button>
        </form>

        <p className="mt-5 text-center text-muted">
          {mode === "login" ? "¿Primera vez acá?" : "¿Ya tenés cuenta?"}{" "}
          <button
            type="button"
            className="font-bold text-brand-link underline"
            onClick={() => {
              setMode(mode === "login" ? "register" : "login");
              setFieldErrors({});
              setFormError(null);
            }}
          >
            {mode === "login" ? "Creá tu cuenta" : "Entrá"}
          </button>
        </p>
      </div>
    </div>
  );
}

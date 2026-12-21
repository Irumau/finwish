import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  EMAIL_NOT_VERIFIED,
  SUPPORTED_CURRENCIES,
  SUPPORTED_COUNTRIES,
  createUserSchema,
  loginUserSchema,
} from "@finwish/shared-types";
import { ApiError } from "@finwish/api-client";
import { Notice } from "../../components/AuthShell";
import { PasswordInput } from "../../components/PasswordInput";
import { Button, Field, SegmentedTabs, Select, TextInput } from "../../components/ui";
import { AuthHero } from "./AuthHero";
import { GoogleButton } from "./GoogleButton";
import { COUNTRY_NAMES } from "../../lib/countries";
import { api } from "../../services/api";
import { useAuth } from "../../store/auth";

type Mode = "login" | "register";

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
  // Al volver de verificar el correo o de cambiar la contraseña llegan el correo y un aviso.
  const stateArrived = useLocation().state as { email?: string; notice?: string } | null;
  // Si la app te sacó de la sesión (cambiaste la contraseña o el correo), el aviso viene del store.
  const [exit] = useState(() => useAuth.getState().exit);
  const arrived = stateArrived ?? exit;
  useEffect(() => {
    useAuth.getState().clearExit();
  }, []);
  const [mode, setMode] = useState<Mode>("login");
  const [values, setValues] = useState({
    email: arrived?.email ?? "",
    password: "",
    firstName: "",
    lastName: "",
    currencyCode: "ARS",
    countryCode: "AR",
  });
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(arrived?.notice ?? null);

  const showGoogleError = useCallback((message: string) => {
    setNotice(null);
    setFormError(message);
  }, []);

  const set = (key: keyof typeof values) => (value: string) => setValues((v) => ({ ...v, [key]: value }));

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    setNotice(null);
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
        // La cuenta nace sin verificar: el código ya viajó por correo, falta ingresarlo.
        navigate("/verificar", { state: { email: values.email.trim().toLowerCase() } });
        return;
      }
      const session = await api.auth.login(
        loginUserSchema.parse({ email: values.email, password: values.password }),
      );
      setSession({ accessToken: session.accessToken, user: session.user });
      navigate("/", { replace: true });
    } catch (e) {
      if (e instanceof ApiError && e.code === EMAIL_NOT_VERIFIED) {
        // Contraseña correcta pero correo sin confirmar: se pide un código nuevo y se sigue en la verificación.
        navigate("/verificar", { state: { email: values.email.trim().toLowerCase(), autoSend: true } });
        return;
      }
      setFormError(e instanceof ApiError ? e.message : "No se pudo completar la acción.");
    } finally {
      setBusy(false);
    }
  }

  const err = (key: string) => fieldErrors[key];
  const invalid = (key: string) => (fieldErrors[key] ? true : undefined);
  const described = (key: string) => (fieldErrors[key] ? `${key}-error` : undefined);

  return (
    <div className="min-h-screen bg-bg md:grid md:grid-cols-2">
      <AuthHero />

      <main className="px-5 pb-10 md:flex md:items-center md:justify-center md:p-10">
        <div className="relative mx-auto -mt-10 w-full max-w-md rounded-card border-pop border-outline bg-surface p-5 shadow-pop md:mt-0">
          <SegmentedTabs<Mode>
            label="Acceso"
            idPrefix="auth"
            value={mode}
            onChange={(target) => {
              setMode(target);
              setFieldErrors({});
              setFormError(null);
            }}
            options={[
              { value: "login", label: "Entrar" },
              { value: "register", label: "Crear cuenta" },
            ]}
          />

          <h2 className="mt-5 font-display text-2xl font-extrabold text-ink">
            {mode === "login" ? "Qué bueno verte de nuevo" : "Empecemos con tu cuenta"}
          </h2>

          <form
            id="auth-panel"
            role="tabpanel"
            aria-labelledby={`auth-tab-${mode}`}
            onSubmit={onSubmit}
            noValidate
            className="mt-4 flex flex-col gap-4"
          >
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
                inputMode="email"
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                value={values.email}
                onChange={(e) => set("email")(e.target.value)}
                aria-invalid={invalid("email")}
                aria-describedby={described("email")}
              />
            </Field>

            <Field label="Contraseña" htmlFor="password" error={err("password")}>
              <PasswordInput
                id="password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                value={values.password}
                onChange={(e) => set("password")(e.target.value)}
                aria-invalid={invalid("password")}
                aria-describedby={described("password")}
              />
            </Field>

            {mode === "register" ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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

            {notice ? <Notice tone="ok">{notice}</Notice> : null}

            {formError ? (
              <p role="alert" className="rounded-chip border-pop border-outline bg-semaphore-red px-3 py-2 font-semibold text-on-pink">
                {formError}
              </p>
            ) : null}

            {mode === "login" ? (
              <Link to="/olvide-mi-contrasena" className="-my-1 inline-flex min-h-touch items-center self-start font-bold text-brand-link">
                ¿Olvidaste tu contraseña?
              </Link>
            ) : null}

            <Button type="submit" disabled={busy} className="min-h-[52px] w-full text-base">
              {busy ? "Un momento…" : mode === "login" ? "Entrar" : "Crear cuenta"}
            </Button>
          </form>

          <div className="mt-4">
            <GoogleButton mode={mode} onError={showGoogleError} />
          </div>

          <p className="mt-4 text-center text-sm text-muted">
            FinWish no se conecta a tu banco: solo guarda lo que vos anotás.
          </p>
        </div>
      </main>
    </div>
  );
}

import { useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { AppShell } from "../../components/AppShell";
import { Notice } from "../../components/AuthShell";
import { Button } from "../../components/ui";
import { Sheet } from "../../components/Sheet";
import { COUNTRY_NAMES } from "../../lib/countries";
import { logout } from "../../services/session";
import { useAuth } from "../../store/auth";
import { EmailForm } from "./EmailForm";
import { NameForm } from "./NameForm";
import { PasswordForm } from "./PasswordForm";
import { RegionForm } from "./RegionForm";

type SheetName = "name" | "region" | "email" | "password";

function PencilIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3z" />
      <path d="M14.5 7.5l3 3" />
    </svg>
  );
}

export function ProfilePage() {
  const user = useAuth((s) => s.user);
  const [leaving, setLeaving] = useState(false);
  // Cuenta recién creada con Google: se abre la edición para que confirme país y moneda antes de cargar montos.
  const welcome = (useLocation().state as { welcome?: boolean } | null)?.welcome === true;
  const [sheet, setSheet] = useState<SheetName | null>(welcome ? "region" : null);
  const [saved, setSaved] = useState<string | null>(null);
  if (!user) return null;

  // Cada fila puede llevar un lápiz que abre la hoja para editar ese dato.
  const rows: ReadonlyArray<{ label: string; value: string; secret?: boolean; edit?: { sheet: SheetName; label: string } }> = [
    { label: "Nombre", value: `${user.firstName} ${user.lastName}`, edit: { sheet: "name", label: "Editar nombre y apellido" } },
    { label: "Correo", value: user.email, ...(user.hasPassword ? { edit: { sheet: "email" as const, label: "Cambiar correo" } } : {}) },
    ...(user.hasPassword
      ? [{ label: "Contraseña", value: "••••••••", secret: true, edit: { sheet: "password" as const, label: "Cambiar contraseña" } }]
      : []),
    { label: "País", value: COUNTRY_NAMES[user.countryCode] ?? user.countryCode, edit: { sheet: "region", label: "Cambiar país" } },
    { label: "Moneda", value: user.currencyCode, edit: { sheet: "region", label: "Cambiar moneda" } },
  ];

  // Cierra la hoja; si el formulario guardó algo, deja el aviso arriba.
  const done = (message: string | null) => {
    setSheet(null);
    setSaved(message);
  };
  const open = (name: SheetName) => {
    setSaved(null);
    setSheet(name);
  };

  const sheets: Record<SheetName, { title: string; body: ReactNode }> = {
    name: { title: "Cambiar nombre", body: <NameForm onDone={done} /> },
    region: { title: "País y moneda", body: <RegionForm onDone={done} /> },
    email: { title: "Cambiar correo", body: <EmailForm onCancel={() => setSheet(null)} /> },
    password: { title: "Cambiar contraseña", body: <PasswordForm onCancel={() => setSheet(null)} /> },
  };

  return (
    <AppShell>
      <header className="relative overflow-hidden rounded-b-band bg-band pb-6 pt-6 text-white">
        <div aria-hidden="true" className="absolute -right-10 -top-12 h-40 w-40 rounded-full bg-band-accent" />
        <div className="relative mx-auto max-w-md px-5">
          <h1 className="font-display text-[28px] font-extrabold leading-tight">Perfil</h1>
          <p className="text-[13px] font-semibold text-band-text">
            {user.firstName} {user.lastName}
          </p>
        </div>
      </header>

      <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pb-6 pt-5">
        {welcome && !saved ? (
          <Notice tone="ok">¡Bienvenido a FinWish! Confirmá tu país y tu moneda: cuando guardes montos, la moneda ya no se puede cambiar.</Notice>
        ) : null}
        {saved ? <Notice tone="ok">{saved}</Notice> : null}

        <dl className="flex flex-col rounded-card border-pop border-outline bg-surface px-4 py-1 shadow-pop">
          {rows.map(({ label, value, secret, edit }) => (
            <div key={label} className="flex min-h-touch items-center gap-3 border-b-2 border-track py-1 last:border-b-0">
              <dt className="w-24 shrink-0 text-sm font-semibold text-muted">{label}</dt>
              <dd className="min-w-0 flex-1 truncate text-right font-bold text-ink">
                {secret ? <span aria-label="Oculta">{value}</span> : value}
              </dd>
              {edit ? (
                <button
                  type="button"
                  aria-label={edit.label}
                  onClick={() => open(edit.sheet)}
                  className="hover-soft -mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-chip text-brand-link outline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-purple"
                >
                  <PencilIcon />
                </button>
              ) : (
                <span aria-hidden="true" className="-mr-2 h-11 w-11 shrink-0" />
              )}
            </div>
          ))}
        </dl>

        {user.hasPassword ? null : (
          <p className="rounded-card border-pop border-dashed border-outline bg-surface p-4 text-sm text-muted">
            Entrás con Google, así que tu correo lo maneja tu cuenta de Google. Si querés entrar también con correo y contraseña,
            cerrá sesión y elegí «¿Olvidaste tu contraseña?» en la pantalla de acceso.
          </p>
        )}

        <Button
          variant="plain"
          className="w-full"
          disabled={leaving}
          onClick={() => {
            setLeaving(true);
            void logout();
          }}
        >
          {leaving ? "Cerrando sesión…" : "Cerrar sesión"}
        </Button>
      </main>

      {sheet ? (
        <Sheet title={sheets[sheet].title} onClose={() => setSheet(null)}>
          {sheets[sheet].body}
        </Sheet>
      ) : null}
    </AppShell>
  );
}

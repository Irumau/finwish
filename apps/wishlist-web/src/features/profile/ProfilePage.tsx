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

export function ProfilePage() {
  const user = useAuth((s) => s.user);
  const [leaving, setLeaving] = useState(false);
  // Cuenta recién creada con Google: se abre la edición para que confirme país y moneda antes de cargar montos.
  const welcome = (useLocation().state as { welcome?: boolean } | null)?.welcome === true;
  const [sheet, setSheet] = useState<SheetName | null>(welcome ? "region" : null);
  const [saved, setSaved] = useState<string | null>(null);
  if (!user) return null;

  const rows = [
    ["Nombre", `${user.firstName} ${user.lastName}`],
    ["Correo", user.email],
    ["País", COUNTRY_NAMES[user.countryCode] ?? user.countryCode],
    ["Moneda", user.currencyCode],
  ] as const;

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

        <dl className="flex flex-col gap-3 rounded-card border-pop border-outline bg-surface p-4 shadow-pop">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-4">
              <dt className="text-sm font-semibold text-muted">{label}</dt>
              <dd className="min-w-0 truncate font-bold text-ink">{value}</dd>
            </div>
          ))}
        </dl>

        <div className="flex flex-col gap-2">
          <Button variant="plain" className="w-full" onClick={() => open("name")}>
            Cambiar nombre
          </Button>
          <Button variant="plain" className="w-full" onClick={() => open("region")}>
            Cambiar país o moneda
          </Button>
          {user.hasPassword ? (
            <>
              <Button variant="plain" className="w-full" onClick={() => open("email")}>
                Cambiar correo
              </Button>
              <Button variant="plain" className="w-full" onClick={() => open("password")}>
                Cambiar contraseña
              </Button>
            </>
          ) : (
            <p className="rounded-card border-pop border-dashed border-outline bg-surface p-4 text-sm text-muted">
              Entrás con Google, así que tu correo lo maneja tu cuenta de Google. Si querés entrar también con correo y contraseña,
              cerrá sesión y elegí «¿Olvidaste tu contraseña?» en la pantalla de acceso.
            </p>
          )}
        </div>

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

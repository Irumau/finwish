import { useState, type ReactNode } from "react";
import { useLocation } from "react-router-dom";
import { Avatar, Button, Notice, PageHeader, PencilIcon, Sheet, ThemeChoice } from "@finwish/ui";
import { AppShell } from "../AppShell";
import { COUNTRY_NAMES } from "../countries";
import { logout } from "../session";
import { useAuth } from "../store";
import { AvatarForm } from "./AvatarForm";
import { CreatePasswordForm } from "./CreatePasswordForm";
import { EmailForm } from "./EmailForm";
import { NameForm } from "./NameForm";
import { PasswordForm } from "./PasswordForm";
import { PriceAlertsToggle } from "./PriceAlertsToggle";
import { RegionForm } from "./RegionForm";

type SheetName = "avatar" | "name" | "region" | "email" | "password" | "create-password";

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
    user.hasPassword
      ? { label: "Contraseña", value: "••••••••", secret: true, edit: { sheet: "password", label: "Cambiar contraseña" } }
      : { label: "Contraseña", value: "Sin contraseña", edit: { sheet: "create-password", label: "Crear contraseña" } },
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
    avatar: { title: "Foto de perfil", body: <AvatarForm onDone={done} /> },
    name: { title: "Cambiar nombre", body: <NameForm onDone={done} /> },
    region: { title: "País y moneda", body: <RegionForm onDone={done} /> },
    email: { title: "Cambiar correo", body: <EmailForm onDone={done} /> },
    "create-password": { title: "Crear contraseña", body: <CreatePasswordForm onDone={done} /> },
    password: { title: "Cambiar contraseña", body: <PasswordForm onCancel={() => setSheet(null)} /> },
  };

  return (
    <AppShell>
      <PageHeader
        title="Perfil"
        subtitle={`${user.firstName} ${user.lastName}`}
        aside={
          <button
            type="button"
            aria-label={user.avatarUrl ? "Cambiar foto de perfil" : "Poner una foto de perfil"}
            onClick={() => open("avatar")}
            className="relative block rounded-full outline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white"
          >
            <Avatar url={user.avatarUrl} name={`${user.firstName} ${user.lastName}`} size={80} className="border-pop border-outline" />
            <span className="absolute -bottom-1 -right-1 inline-flex h-8 w-8 items-center justify-center rounded-full border-pop border-outline bg-surface text-brand-link">
              <PencilIcon size={16} />
            </span>
          </button>
        }
      />

      <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pb-6 pt-5">
        {welcome && !saved ? (
          <Notice tone="ok">¡Bienvenido a FinWish! Confirmá tu país y tu moneda: cuando guardes montos, la moneda ya no se puede cambiar.</Notice>
        ) : null}
        {saved ? <Notice tone="ok">{saved}</Notice> : null}

        <dl className="flex flex-col rounded-card border-pop border-outline bg-surface px-4 py-1 shadow-pop">
          {rows.map(({ label, value, secret, edit }) => (
            <div key={label} className="flex min-h-[56px] items-center gap-2 border-b-2 border-track py-2 last:border-b-0">
              <div className="min-w-0 flex-1">
                <dt className="text-xs font-semibold text-muted">{label}</dt>
                <dd className="truncate font-bold text-ink">{secret ? <span aria-label="Oculta">{value}</span> : value}</dd>
              </div>
              {edit ? (
                <button
                  type="button"
                  aria-label={edit.label}
                  onClick={() => open(edit.sheet)}
                  className="hover-soft -mr-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-chip text-brand-link outline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-purple"
                >
                  <PencilIcon />
                </button>
              ) : null}
            </div>
          ))}
        </dl>

        {user.hasPassword ? null : (
          <p className="rounded-card border-pop border-dashed border-outline bg-surface p-4 text-sm text-muted">
            Entrás con Google. Si creás una contraseña, vas a poder entrar también con tu correo y cambiarlo cuando quieras.
          </p>
        )}

        <ThemeChoice />
        <PriceAlertsToggle />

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

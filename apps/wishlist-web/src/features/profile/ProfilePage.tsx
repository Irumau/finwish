import { useState } from "react";
import { AppShell } from "../../components/AppShell";
import { Button } from "../../components/ui";
import { COUNTRY_NAMES } from "../../lib/countries";
import { logout } from "../../services/session";
import { useAuth } from "../../store/auth";

export function ProfilePage() {
  const user = useAuth((s) => s.user);
  const [leaving, setLeaving] = useState(false);
  if (!user) return null;

  const rows = [
    ["Correo", user.email],
    ["Moneda", user.currencyCode],
    ["País", COUNTRY_NAMES[user.countryCode] ?? user.countryCode],
  ] as const;

  return (
    <AppShell>
      <header className="relative overflow-hidden rounded-b-band bg-band px-5 pb-6 pt-6 text-white">
        <div aria-hidden="true" className="absolute -right-10 -top-12 h-40 w-40 rounded-full bg-band-accent" />
        <div className="relative mx-auto max-w-5xl">
          <h1 className="font-display text-[28px] font-extrabold leading-tight">Perfil</h1>
          <p className="text-[13px] font-semibold text-band-text">
            {user.firstName} {user.lastName}
          </p>
        </div>
      </header>

      <main className="mx-auto max-w-md px-5 pt-5">
        <dl className="flex flex-col gap-3 rounded-card border-pop border-outline bg-surface p-4 shadow-pop">
          {rows.map(([label, value]) => (
            <div key={label} className="flex items-baseline justify-between gap-4">
              <dt className="text-sm font-semibold text-muted">{label}</dt>
              <dd className="min-w-0 truncate font-bold text-ink">{value}</dd>
            </div>
          ))}
        </dl>
        <Button
          variant="plain"
          className="mt-5 w-full"
          disabled={leaving}
          onClick={() => {
            setLeaving(true);
            void logout();
          }}
        >
          {leaving ? "Cerrando sesión…" : "Cerrar sesión"}
        </Button>
      </main>
    </AppShell>
  );
}

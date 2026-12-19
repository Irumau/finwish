import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { SUPPORTED_COUNTRIES, SUPPORTED_CURRENCIES } from "@finwish/shared-types";
import { ApiError } from "@finwish/api-client";
import { AppShell } from "../../components/AppShell";
import { Notice } from "../../components/AuthShell";
import { Button, Field, Select } from "../../components/ui";
import { COUNTRY_NAMES } from "../../lib/countries";
import { api } from "../../services/api";
import { logout } from "../../services/session";
import { useAuth } from "../../store/auth";

export function ProfilePage() {
  const user = useAuth((s) => s.user);
  const setUser = useAuth((s) => s.setUser);
  const queryClient = useQueryClient();
  const [leaving, setLeaving] = useState(false);
  const [editing, setEditing] = useState(false);
  const [countryCode, setCountryCode] = useState(user?.countryCode ?? "AR");
  const [currencyCode, setCurrencyCode] = useState(user?.currencyCode ?? "ARS");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  if (!user) return null;

  const rows = [
    ["Correo", user.email],
    ["Moneda", user.currencyCode],
    ["País", COUNTRY_NAMES[user.countryCode] ?? user.countryCode],
  ] as const;

  function startEditing() {
    if (!user) return;
    setCountryCode(user.countryCode);
    setCurrencyCode(user.currencyCode);
    setError(null);
    setSaved(false);
    setEditing(true);
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!user) return;
    setError(null);
    // Solo se manda lo que cambió.
    const changes = {
      ...(countryCode !== user.countryCode ? { countryCode: countryCode as typeof user.countryCode } : {}),
      ...(currencyCode !== user.currencyCode ? { currencyCode: currencyCode as typeof user.currencyCode } : {}),
    };
    if (Object.keys(changes).length === 0) {
      setEditing(false);
      return;
    }
    setBusy(true);
    try {
      const result = await api.users.update(changes);
      setUser(result.user);
      // Precios y ofertas dependen de la moneda y el país: se vuelven a pedir.
      await queryClient.invalidateQueries();
      setSaved(true);
      setEditing(false);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "No se pudieron guardar los cambios.");
    } finally {
      setBusy(false);
    }
  }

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

      <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pt-5">
        {saved ? <Notice tone="ok">Listo, guardamos tus cambios.</Notice> : null}

        {editing ? (
          <form
            onSubmit={onSubmit}
            noValidate
            className="flex flex-col gap-4 rounded-card border-pop border-outline bg-surface p-4 shadow-pop"
          >
            <Field label="País" htmlFor="countryCode">
              <Select id="countryCode" value={countryCode} onChange={(e) => setCountryCode(e.target.value as typeof countryCode)}>
                {SUPPORTED_COUNTRIES.map((code) => (
                  <option key={code} value={code}>
                    {COUNTRY_NAMES[code] ?? code}
                  </option>
                ))}
              </Select>
            </Field>
            <p className="-mt-2 text-sm text-muted">Define en qué país buscamos ofertas más baratas para tus deseos.</p>

            <Field label="Moneda" htmlFor="currencyCode">
              <Select
                id="currencyCode"
                value={currencyCode}
                onChange={(e) => setCurrencyCode(e.target.value as typeof currencyCode)}
              >
                {SUPPORTED_CURRENCIES.map((code) => (
                  <option key={code} value={code}>
                    {code}
                  </option>
                ))}
              </Select>
            </Field>
            <p className="-mt-2 text-sm text-muted">
              Es la moneda en la que ves tus precios y montos. Si ya guardaste registros, presupuestos o metas, no se puede
              cambiar porque esos montos no se convierten solos.
            </p>

            {error ? <Notice tone="error">{error}</Notice> : null}

            <div className="grid grid-cols-2 gap-3">
              <Button variant="plain" disabled={busy} onClick={() => setEditing(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={busy}>
                {busy ? "Guardando…" : "Guardar"}
              </Button>
            </div>
          </form>
        ) : (
          <>
            <dl className="flex flex-col gap-3 rounded-card border-pop border-outline bg-surface p-4 shadow-pop">
              {rows.map(([label, value]) => (
                <div key={label} className="flex items-baseline justify-between gap-4">
                  <dt className="text-sm font-semibold text-muted">{label}</dt>
                  <dd className="min-w-0 truncate font-bold text-ink">{value}</dd>
                </div>
              ))}
            </dl>
            <Button variant="plain" className="w-full" onClick={startEditing}>
              Cambiar país o moneda
            </Button>
          </>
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
    </AppShell>
  );
}

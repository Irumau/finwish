import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { SUPPORTED_COUNTRIES, SUPPORTED_CURRENCIES } from "@finwish/shared-types";
import { ApiError } from "@finwish/api-client";
import { Notice } from "../../components/AuthShell";
import { Button, Field, Select } from "../../components/ui";
import { COUNTRY_NAMES } from "../../lib/countries";
import { api } from "../../services/api";
import { useAuth } from "../../store/auth";

/** Cambiar país y moneda base. Solo se manda lo que cambió. */
export function RegionForm({ onDone }: { onDone: (message: string | null) => void }) {
  const user = useAuth((s) => s.user);
  const setUser = useAuth((s) => s.setUser);
  const queryClient = useQueryClient();
  const [countryCode, setCountryCode] = useState(user?.countryCode ?? "AR");
  const [currencyCode, setCurrencyCode] = useState(user?.currencyCode ?? "ARS");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!user) return null;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    if (!user) return;
    setError(null);
    const changes = {
      ...(countryCode !== user.countryCode ? { countryCode: countryCode as typeof user.countryCode } : {}),
      ...(currencyCode !== user.currencyCode ? { currencyCode: currencyCode as typeof user.currencyCode } : {}),
    };
    if (Object.keys(changes).length === 0) return onDone(null);

    setBusy(true);
    try {
      const result = await api.users.update(changes);
      setUser(result.user);
      // Precios y ofertas dependen de la moneda y el país: se vuelven a pedir.
      await queryClient.invalidateQueries();
      onDone("Listo, guardamos tus cambios.");
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "No se pudieron guardar los cambios.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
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
        <Select id="currencyCode" value={currencyCode} onChange={(e) => setCurrencyCode(e.target.value as typeof currencyCode)}>
          {SUPPORTED_CURRENCIES.map((code) => (
            <option key={code} value={code}>
              {code}
            </option>
          ))}
        </Select>
      </Field>
      <p className="-mt-2 text-sm text-muted">
        Es la moneda en la que ves tus precios y montos. Si ya guardaste registros, presupuestos o metas, no se puede cambiar
        porque esos montos no se convierten solos.
      </p>

      {error ? <Notice tone="error">{error}</Notice> : null}
      <div className="grid grid-cols-2 gap-3">
        <Button variant="plain" disabled={busy} onClick={() => onDone(null)}>
          Cancelar
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? "Guardando…" : "Guardar"}
        </Button>
      </div>
    </form>
  );
}

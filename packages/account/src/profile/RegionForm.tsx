import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { errorMessage } from "@finwish/api-client";
import { FormActions, Notice } from "@finwish/ui";
import { api } from "../api";
import { useAuth } from "../store";
import { RegionFields } from "./RegionFields";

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
      ...(countryCode !== user.countryCode ? { countryCode } : {}),
      ...(currencyCode !== user.currencyCode ? { currencyCode } : {}),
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
      setError(errorMessage(e, "No se pudieron guardar los cambios."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <RegionFields
        country={countryCode}
        currency={currencyCode}
        currencyHint="Es la moneda en la que ves tus precios y montos. Si ya guardaste registros, presupuestos o metas, no se puede cambiar porque esos montos no se convierten solos."
        onCountry={setCountryCode}
        onCurrency={setCurrencyCode}
      />

      {error ? <Notice tone="error">{error}</Notice> : null}
      <FormActions submit="Guardar" busy={busy} onCancel={() => onDone(null)} />
    </form>
  );
}

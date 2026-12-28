import { useState, type FormEvent } from "react";
import type { User } from "@finwish/shared-types";
import { ApiError, errorMessage } from "@finwish/api-client";
import { AuthShell, Button, Notice } from "@finwish/ui";
import { api } from "../api";
import { COUNTRY_CURRENCY, guessCountry } from "../countries";
import { RegionFields } from "../profile/RegionFields";
import { logout } from "../session";
import { useAuth } from "../store";

/**
 * Primer ingreso de quien entró con Google: Google no dice de qué país es. Se pregunta antes de mostrar la app porque,
 * con montos ya guardados, la moneda no se puede cambiar.
 */
export function RegionPage({ user }: { user: User }) {
  const setUser = useAuth((s) => s.setUser);
  const [country, setCountry] = useState(guessCountry);
  const [currency, setCurrency] = useState(COUNTRY_CURRENCY[country]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      setUser((await api.users.update({ countryCode: country, currencyCode: currency })).user);
    } catch (e) {
      // Una cuenta anterior a esta pantalla puede tener montos: su moneda ya no cambia, pero el país sí
      if (e instanceof ApiError && e.status === 409) {
        setCurrency(user.currencyCode);
        setError(`Ya tenés montos guardados en ${user.currencyCode}, así que tu moneda queda como está. Tocá Empezar para confirmar el país.`);
      } else setError(errorMessage(e, "No se pudieron guardar tus datos."));
      setBusy(false);
    }
  }

  return (
    <AuthShell title={`¡Hola, ${user.firstName}!`} intro="Antes de empezar, confirmá tu país y tu moneda.">
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <RegionFields
          country={country}
          currency={currency}
          currencyHint="Vas a ver tus gastos y tus deseos en esta moneda. Elegila bien: cuando guardes montos, ya no se puede cambiar."
          onCountry={(next) => {
            setCountry(next);
            setCurrency(COUNTRY_CURRENCY[next]);
          }}
          onCurrency={setCurrency}
        />
        {error ? <Notice tone="error">{error}</Notice> : null}
        <Button type="submit" disabled={busy} className="min-h-[52px] w-full text-base">
          {busy ? "Guardando…" : "Empezar"}
        </Button>
      </form>

      <div className="mt-4 flex justify-center">
        <button type="button" onClick={() => void logout()} className="inline-flex min-h-touch items-center font-bold text-brand-link">
          Entrar con otra cuenta
        </button>
      </div>
    </AuthShell>
  );
}

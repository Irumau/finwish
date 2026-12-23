import { useState } from "react";
import { ApiError } from "@finwish/api-client";
import { Checkbox } from "../../components/ui";
import { api } from "../../services/api";
import { useAuth } from "../../store/auth";

/** Prende o apaga los correos de baja de precio. Se guarda al tocar. */
export function PriceAlertsToggle() {
  const user = useAuth((s) => s.user);
  const setUser = useAuth((s) => s.setUser);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!user) return null;

  async function onChange(priceAlertsEmail: boolean) {
    setBusy(true);
    setError(null);
    try {
      setUser((await api.users.update({ priceAlertsEmail })).user);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "No se pudo guardar el cambio.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <Checkbox checked={user.priceAlertsEmail} disabled={busy} onChange={(e) => void onChange(e.target.checked)}>
        Avisarme por correo cuando baje el precio de un deseo
      </Checkbox>
      {error ? (
        <p role="alert" className="text-sm font-semibold text-ink">
          {error}
        </p>
      ) : null}
    </div>
  );
}

import { useState } from "react";
import { Link } from "react-router-dom";
import type { RecordView } from "@finwish/shared-types";
import { AppShell, useAuth } from "@finwish/account";
import { errorMessage } from "@finwish/api-client";
import { Button, LoadError, PageHeader, PlusIcon } from "@finwish/ui";
import { useTodayRecords } from "../records/hooks";
import { RecordEditor } from "../records/RecordEditor";
import { RecordList } from "../records/RecordList";

const todayText = () => {
  const text = new Date().toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** Inicio de la app de gastos: anotar y ver lo de hoy. El disponible, la racha y la meta más cercana van acá. */
export function HomePage() {
  const user = useAuth((s) => s.user);
  const records = useTodayRecords();
  const [editing, setEditing] = useState<RecordView | null | undefined>(undefined);
  if (!user) return null;

  return (
    <AppShell>
      <PageHeader title={`¡Hola, ${user.firstName}!`} subtitle={todayText()} />
      <main className="mx-auto flex max-w-md flex-col gap-5 px-5 pt-5">
        <Button className="min-h-[56px] w-full font-display text-base font-extrabold" onClick={() => setEditing(null)}>
          <PlusIcon strokeWidth={3} />
          Registrar
        </Button>

        <section>
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg font-extrabold text-ink">Hoy</h2>
            <Link to="/registros" className="inline-flex min-h-touch items-center text-sm font-bold text-brand-link">
              Ver todo
            </Link>
          </div>
          {records.isPending ? (
            <p role="status" className="text-sm font-semibold text-muted">
              Cargando…
            </p>
          ) : records.isError ? (
            <LoadError onRetry={() => void records.refetch()}>{errorMessage(records.error, "No pudimos cargar lo de hoy.")}</LoadError>
          ) : records.data.items.length === 0 ? (
            <p className="text-sm text-muted">Todavía no anotaste nada hoy.</p>
          ) : (
            <RecordList hideDays records={records.data.items} baseCurrency={user.currencyCode} onOpen={setEditing} />
          )}
        </section>
      </main>

      {editing !== undefined ? (
        <RecordEditor record={editing} baseCurrency={user.currencyCode} onClose={() => setEditing(undefined)} />
      ) : null}
    </AppShell>
  );
}

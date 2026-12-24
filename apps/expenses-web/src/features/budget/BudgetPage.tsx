import { useState } from "react";
import { Link } from "react-router-dom";
import type { BudgetMode } from "@finwish/shared-types";
import { AppShell, useAuth } from "@finwish/account";
import { errorMessage } from "@finwish/api-client";
import { Button, ChevronLeftIcon, ErrorText, LoadError, PageHeader, SegmentedChoice } from "@finwish/ui";
import { currentMonth, monthLabel } from "../records/dates";
import { useMonthSummary } from "../records/hooks";
import { CapsSection } from "./CapsSection";
import { GuideBars } from "./GuideBars";
import { GuideEditor } from "./GuideEditor";
import { useBudgetSettings, useUpdateBudgetSettings } from "./hooks";

const MODES: { value: BudgetMode; label: string; text: string }[] = [
  {
    value: "LIGHT",
    label: "Ligero",
    text: "Sin presupuesto: anotás y ves cuánto te queda. Guía reparte tus ingresos en necesidades, gustos y ahorro; Detallado le pone un tope a cada categoría.",
  },
  { value: "GUIDED", label: "Guía", text: "Tus ingresos de este mes, repartidos en tres partes." },
  { value: "DETAILED", label: "Detallado", text: "Un tope por mes para cada categoría que quieras cuidar." },
];

/** Presupuesto: elegir el modo y seguirlo durante el mes. */
export function BudgetPage() {
  const user = useAuth((s) => s.user);
  const settings = useBudgetSettings();
  const summary = useMonthSummary(currentMonth());
  const update = useUpdateBudgetSettings();
  const [adjusting, setAdjusting] = useState(false);
  if (!user) return null;

  return (
    <AppShell>
      <PageHeader title="Presupuesto" subtitle={monthLabel(currentMonth())} />
      <main className="mx-auto flex max-w-md flex-col gap-5 px-5 pt-3">
        <Link to="/" className="-mb-2 -ml-1 inline-flex min-h-touch items-center gap-1 self-start text-sm font-bold text-brand-link">
          <ChevronLeftIcon size={18} />
          Inicio
        </Link>

        {settings.isPending ? (
          <p role="status" className="font-semibold text-muted">
            Cargando…
          </p>
        ) : settings.isError ? (
          <LoadError onRetry={() => void settings.refetch()}>{errorMessage(settings.error, "No pudimos cargar tu presupuesto.")}</LoadError>
        ) : (
          <>
            <div className="flex flex-col gap-2.5">
              <SegmentedChoice<BudgetMode>
                name="budget-mode"
                legend="¿Cómo te querés organizar?"
                value={settings.data.mode}
                onChange={(mode) => update.mutate({ mode })}
                options={MODES}
              />
              <p aria-live="polite" className="text-sm text-muted">
                {MODES.find(({ value }) => value === settings.data.mode)?.text}
              </p>
            </div>
            {update.error ? <ErrorText>{errorMessage(update.error, "No se pudo cambiar el modo.")}</ErrorText> : null}

            {settings.data.mode === "DETAILED" ? <CapsSection month={summary.data} currency={user.currencyCode} /> : null}
            {settings.data.mode === "GUIDED" ? (
              <section aria-label="Tu reparto" className="flex flex-col gap-5">
                {summary.isError ? (
                  <LoadError onRetry={() => void summary.refetch()}>{errorMessage(summary.error, "No pudimos cargar tus totales.")}</LoadError>
                ) : summary.data && Number(summary.data.income) === 0 ? (
                  <p className="rounded-button border-pop border-dashed border-outline bg-track p-4 text-sm font-semibold text-ink">
                    Anotá un ingreso de este mes y lo repartimos en tres.
                  </p>
                ) : summary.data ? (
                  <GuideBars month={summary.data} settings={settings.data} />
                ) : null}
                <Button variant="plain" onClick={() => setAdjusting(true)}>
                  Ajustar el reparto
                </Button>
              </section>
            ) : null}
            {adjusting ? <GuideEditor settings={settings.data} onClose={() => setAdjusting(false)} /> : null}
          </>
        )}
      </main>
    </AppShell>
  );
}

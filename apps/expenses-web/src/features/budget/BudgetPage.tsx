import { useState } from "react";
import { Link } from "react-router-dom";
import type { BudgetMode } from "@finwish/shared-types";
import { AppShell, useAuth } from "@finwish/account";
import { errorMessage } from "@finwish/api-client";
import { Button, ChevronLeftIcon, ErrorText, LoadError, PageHeader } from "@finwish/ui";
import { currentMonth, monthLabel } from "../records/dates";
import { useMonthSummary } from "../records/hooks";
import { CapsSection } from "./CapsSection";
import { GuideBars } from "./GuideBars";
import { GuideEditor } from "./GuideEditor";
import { useBudgetSettings, useUpdateBudgetSettings } from "./hooks";

const MODES: { mode: BudgetMode; name: string; text: string }[] = [
  { mode: "LIGHT", name: "Ligero", text: "Sin presupuesto: anotás y ves cuánto te queda." },
  { mode: "GUIDED", name: "Guía", text: "Tus ingresos en tres partes: necesidades, gustos y ahorro." },
  { mode: "DETAILED", name: "Detallado", text: "Un tope para cada categoría que quieras cuidar." },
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
            <fieldset className="min-w-0">
              <legend className="mb-2 font-display text-lg font-extrabold text-ink">¿Cómo te querés organizar?</legend>
              <div className="flex flex-col gap-2.5">
                {MODES.map(({ mode, name, text }) => {
                  const active = settings.data.mode === mode;
                  return (
                    <label
                      key={mode}
                      className={`flex min-h-[60px] cursor-pointer flex-col justify-center rounded-button border-pop border-outline px-4 py-2.5 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-purple ${active ? "bg-brand-pink text-on-pink" : "bg-surface text-ink"}`}
                    >
                      <input
                        type="radio"
                        name="budget-mode"
                        value={mode}
                        checked={active}
                        onChange={() => update.mutate({ mode })}
                        className="sr-only"
                      />
                      <span className="font-display text-base font-extrabold leading-tight">{name}</span>
                      <span className={`text-sm ${active ? "font-semibold" : "text-muted"}`}>{text}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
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

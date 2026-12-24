import { useState } from "react";
import { AppShell, useAuth } from "@finwish/account";
import { errorMessage } from "@finwish/api-client";
import { Button, LoadError, PageHeader, PlusIcon, SparkIcon } from "@finwish/ui";
import { DEFAULT_BUDGET_SETTINGS } from "@finwish/shared-types";
import { BudgetCard } from "../budget/BudgetCard";
import { useBudgetSettings } from "../budget/hooks";
import { currentMonth } from "../records/dates";
import { useMonthSummary, useStreak, useTodayRecords, useTodaySummary } from "../records/hooks";
import { RecordEditor } from "../records/RecordEditor";
import { RecordList } from "../records/RecordList";
import { AvailableRing } from "./AvailableRing";
import { AvoidedSheet } from "./AvoidedSheet";
import { DailyLimit, FirstIncome } from "./DailyLimit";
import { NearestGoalCard } from "./GoalCard";
import { useActiveGoals } from "./hooks";
import { Section } from "./Section";
import { StreakBadge, StreakWeek } from "./StreakWeek";

const todayText = () => {
  const text = new Date().toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
  return text.charAt(0).toUpperCase() + text.slice(1);
};

const mainAction = "min-h-[56px] whitespace-nowrap px-2 font-display text-[15px] font-extrabold leading-tight min-[360px]:text-base";

/** Inicio de la app de gastos: cuánto queda este mes y para hoy, la racha, la meta más cercana y lo de hoy. */
export function HomePage() {
  const user = useAuth((s) => s.user);
  const records = useTodayRecords();
  const summary = useMonthSummary(currentMonth());
  const daySummary = useTodaySummary();
  const streak = useStreak();
  const goals = useActiveGoals();
  const budget = useBudgetSettings();
  // Si no se pudo leer el modo, se muestra como Ligero; mientras carga se espera, para no mostrar un número que cambie
  const settings = budget.data ?? (budget.isError ? DEFAULT_BUDGET_SETTINGS : null);
  const [open, setOpen] = useState<"expense" | "income" | "avoided" | null>(null);
  if (!user) return null;
  const close = () => setOpen(null);
  // Sin ingresos no hay nada que calcular: el primer paso pasa adelante
  const needsIncome = summary.data !== undefined && Number(summary.data.income) === 0;

  return (
    <AppShell>
      <PageHeader
        wide
        title={`¡Hola, ${user.firstName}!`}
        subtitle={todayText()}
        aside={streak.data?.current ? <StreakBadge days={streak.data.current} /> : null}
      >
        <div className="mx-auto flex w-full max-w-md flex-col gap-3.5 md:max-w-none md:grid md:grid-cols-2 md:items-center md:gap-8">
          {summary.isError ? (
            <div className="flex flex-col items-center gap-2 py-4 text-center">
              <p className="font-semibold">No pudimos calcular tu disponible.</p>
              <Button variant="plain" onClick={() => void summary.refetch()}>
                Reintentar
              </Button>
            </div>
          ) : (
            <AvailableRing summary={summary.data} onAddIncome={() => setOpen("income")} />
          )}
          <StreakWeek streak={streak.data} />
        </div>
      </PageHeader>

      {/* En tablet y compu, dos columnas: lo del día a la izquierda, el plan a la derecha. El orden del celular no cambia. */}
      <main className="mx-auto grid max-w-md gap-5 px-5 pt-5 md:max-w-5xl md:grid-cols-2 md:grid-rows-[auto_1fr] md:gap-x-8">
        <div className="flex min-w-0 flex-col gap-5">
          {needsIncome ? (
            <FirstIncome onAdd={() => setOpen("income")} />
          ) : summary.data && daySummary.data && settings ? (
            <DailyLimit month={summary.data} day={daySummary.data} settings={settings} />
          ) : null}

          <div className="grid grid-cols-[auto_auto] gap-2.5 min-[360px]:gap-3">
            <Button variant={needsIncome ? "plain" : "primary"} className={mainAction} onClick={() => setOpen("expense")}>
              <PlusIcon strokeWidth={3} />
              Registrar
            </Button>
            <Button variant="plain" className={mainAction} onClick={() => setOpen("avoided")}>
              {/* A 320 px el ícono no entra; el texto alcanza */}
              <span className="hidden shrink-0 text-brand-purple min-[360px]:block">
                <SparkIcon />
              </span>
              Gasto evitado
            </Button>
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-5 md:row-span-2">
          {summary.data && settings ? <BudgetCard settings={settings} month={summary.data} /> : null}

          {goals.isError ? (
            <LoadError onRetry={() => void goals.refetch()}>{errorMessage(goals.error, "No pudimos cargar tus metas.")}</LoadError>
          ) : goals.data ? (
            <NearestGoalCard goal={goals.data[0]} currency={user.currencyCode} />
          ) : null}
        </div>

        <div className="min-w-0">
          <Section title="Hoy" link={{ to: "/registros", label: "Ver todo" }}>
            {records.isPending ? (
              <p role="status" className="text-sm font-semibold text-muted">
                Cargando…
              </p>
            ) : records.isError ? (
              <LoadError onRetry={() => void records.refetch()}>{errorMessage(records.error, "No pudimos cargar lo de hoy.")}</LoadError>
            ) : records.data.items.length === 0 ? (
              <p className="text-sm text-muted">Todavía no anotaste nada hoy.</p>
            ) : (
              <RecordList hideDays records={records.data.items} baseCurrency={user.currencyCode} />
            )}
          </Section>
        </div>
      </main>

      {open === "avoided" ? <AvoidedSheet currency={user.currencyCode} onClose={close} /> : null}
      {open === "expense" || open === "income" ? (
        <RecordEditor
          record={null}
          baseCurrency={user.currencyCode}
          initialType={open === "income" ? "INCOME" : "EXPENSE"}
          onClose={close}
        />
      ) : null}
    </AppShell>
  );
}

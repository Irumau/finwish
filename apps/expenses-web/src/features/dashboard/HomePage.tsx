import { useState } from "react";
import { Link } from "react-router-dom";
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
import { DailyLimit } from "./DailyLimit";
import { NearestGoalCard } from "./GoalCard";
import { useActiveGoals } from "./hooks";
import { StreakBadge, StreakWeek } from "./StreakWeek";

const todayText = () => {
  const text = new Date().toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
  return text.charAt(0).toUpperCase() + text.slice(1);
};

const mainAction = "min-h-[56px] px-2 font-display text-[15px] font-extrabold leading-tight min-[360px]:text-base";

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

  return (
    <AppShell>
      <PageHeader title={`¡Hola, ${user.firstName}!`} subtitle={todayText()} aside={streak.data?.current ? <StreakBadge days={streak.data.current} /> : null}>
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
      </PageHeader>

      <main className="mx-auto flex max-w-md flex-col gap-5 px-5 pt-5">
        {summary.data && daySummary.data && settings ? (
          <DailyLimit month={summary.data} day={daySummary.data} settings={settings} />
        ) : null}

        <div className="grid grid-cols-2 gap-3">
          <Button className={mainAction} onClick={() => setOpen("expense")}>
            <PlusIcon strokeWidth={3} />
            Registrar
          </Button>
          <Button variant="plain" className={mainAction} onClick={() => setOpen("avoided")}>
            <span className="shrink-0 text-brand-purple">
              <SparkIcon />
            </span>
            <span className="text-left">Gasto evitado</span>
          </Button>
        </div>

        {summary.data && settings ? <BudgetCard settings={settings} month={summary.data} /> : null}

        {goals.isError ? (
          <LoadError onRetry={() => void goals.refetch()}>{errorMessage(goals.error, "No pudimos cargar tus metas.")}</LoadError>
        ) : goals.data ? (
          <NearestGoalCard goal={goals.data[0]} currency={user.currencyCode} />
        ) : null}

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
            <RecordList hideDays records={records.data.items} baseCurrency={user.currencyCode} />
          )}
        </section>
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

import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import type { RecordView } from "@finwish/shared-types";
import { AppShell, useAuth } from "@finwish/account";
import { errorMessage } from "@finwish/api-client";
import { Button, ChevronLeftIcon, ChevronRightIcon, EmptyState, formatMoney, LoadError, PageHeader, PlusIcon, RefreshIcon, SegmentedTabs } from "@finwish/ui";
import { currentMonth, monthLabel, monthRange, shiftMonth, today } from "./dates";
import { useMonthRecords, useMonthSummary } from "./hooks";
import { RecordEditor } from "./RecordEditor";
import { RecordList } from "./RecordList";

type Filter = "all" | RecordView["type"];

export function RecordsPage() {
  const user = useAuth((s) => s.user);
  const [month, setMonth] = useState(currentMonth);
  const [filter, setFilter] = useState<Filter>("all");
  const [adding, setAdding] = useState(false);
  const records = useMonthRecords(month, filter === "all" ? undefined : filter);
  const summary = useMonthSummary(month);
  if (!user) return null;

  const currency = user.currencyCode;
  const items = records.data?.pages.flatMap((page) => page.items) ?? [];
  const spent = summary.data ? Number(summary.data.expenses.fixed) + Number(summary.data.expenses.variable) : null;
  const monthName = monthLabel(month).split(" ")[0]?.toLowerCase();

  return (
    <AppShell>
      <PageHeader title="Registros" subtitle="Lo que gastás y lo que te entra" />
      <main className="mx-auto flex max-w-md flex-col gap-4 px-5 pt-4">
        <div className="flex items-center justify-between gap-2">
          <MonthButton label="Mes anterior" onClick={() => setMonth(shiftMonth(month, -1))}>
            <ChevronLeftIcon />
          </MonthButton>
          <p aria-live="polite" className="font-display text-lg font-extrabold text-ink">
            {monthLabel(month)}
          </p>
          <MonthButton label="Mes siguiente" disabled={month >= currentMonth()} onClick={() => setMonth(shiftMonth(month, 1))}>
            <ChevronRightIcon />
          </MonthButton>
        </div>

        <div className="rounded-card border-pop border-outline bg-surface shadow-pop">
          <dl className="grid grid-cols-2 divide-x-2 divide-track py-3">
            <Total label="Gastos" value={spent === null ? null : formatMoney(spent.toFixed(2), currency)} />
            <Total label="Ingresos" value={summary.data ? formatMoney(summary.data.income, currency) : null} />
          </dl>
          <Link
            to="/registros/repetidos"
            className="flex min-h-touch items-center gap-2 border-t-pop border-track px-3 text-sm font-bold text-brand-link min-[360px]:px-4"
          >
            <RefreshIcon size={18} />
            <span className="flex-1">Lo que se repite</span>
            <ChevronRightIcon size={18} />
          </Link>
        </div>

        <Button className="min-h-[52px] w-full font-display text-base font-extrabold" onClick={() => setAdding(true)}>
          <PlusIcon strokeWidth={3} />
          Registrar
        </Button>

        <SegmentedTabs<Filter>
          label="Qué movimientos ver"
          idPrefix="records"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "Todos" },
            { value: "EXPENSE", label: "Gastos" },
            { value: "INCOME", label: "Ingresos" },
          ]}
        />

        <div id="records-panel" role="tabpanel" aria-labelledby={`records-tab-${filter}`}>
          {records.isPending ? (
            <p role="status" className="font-semibold text-muted">
              Cargando tus movimientos…
            </p>
          ) : records.isError && items.length === 0 ? (
            <LoadError onRetry={() => void records.refetch()}>{errorMessage(records.error, "No pudimos cargar tus movimientos.")}</LoadError>
          ) : items.length === 0 ? (
            <EmptyState
              title={`${filter === "INCOME" ? "Ningún ingreso" : filter === "EXPENSE" ? "Ningún gasto" : "Nada anotado"} en ${monthName}.`}
            >
              {month === currentMonth() ? "Tocá Registrar: con el monto y la categoría alcanza." : "Si te acordás de algo, tocá Registrar: ya queda con fecha de ese mes."}
            </EmptyState>
          ) : (
            <div className="flex flex-col gap-4">
              <RecordList records={items} baseCurrency={currency} partial={records.hasNextPage} />
              {records.hasNextPage ? (
                <Button variant="plain" className="w-full" disabled={records.isFetchingNextPage} onClick={() => void records.fetchNextPage()}>
                  {records.isFetchingNextPage ? "Cargando…" : "Ver más"}
                </Button>
              ) : null}
            </div>
          )}
        </div>
      </main>

      {adding ? (
        <RecordEditor
          record={null}
          baseCurrency={currency}
          initialDay={month === currentMonth() ? today() : monthRange(month).to}
          onClose={() => setAdding(false)}
        />
      ) : null}
    </AppShell>
  );
}

function MonthButton({ label, disabled = false, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="hover-soft inline-flex h-11 w-11 items-center justify-center rounded-chip text-brand-link disabled:opacity-30"
    >
      {children}
    </button>
  );
}

function Total({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="min-w-0 px-3 min-[360px]:px-4">
      <dt className="text-xs font-semibold text-muted">{label}</dt>
      <dd
        className={`break-words font-display font-extrabold leading-tight tabular-nums text-ink min-[380px]:text-lg ${(value?.length ?? 0) > 13 ? "text-[15px]" : "text-lg"}`}
      >
        {value ?? "…"}
      </dd>
    </div>
  );
}

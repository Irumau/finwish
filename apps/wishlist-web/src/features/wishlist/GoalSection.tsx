import { useState, type FormEvent } from "react";
import {
  createContributionSchema,
  createSavingsGoalSchema,
  goalForecast,
  type SavingsGoalView,
  type WishlistItemView,
  parseAmount,
} from "@finwish/shared-types";
import { errorMessage } from "@finwish/api-client";
import { Button, ErrorText, Field, FormActions, formatMoney, formatShortDate, TextInput } from "@finwish/ui";
import {
  useAddContribution,
  useAvailableGoals,
  useContributions,
  useLinkGoal,
  useCreateGoalForItem,
  useRemoveContribution,
} from "./goal-hooks";
import { useDisplayMoney } from "./useDisplayMoney";


/**
 * Cuerpo de la hoja "Crear meta de ahorro": si hay metas libres (por ejemplo la de un deseo que se quitó),
 * se ofrecen primero para reutilizarlas con sus aportes; debajo queda el formulario de meta nueva.
 */
export function GoalSheetBody({
  item,
  baseCurrency,
  onDone,
}: {
  item: WishlistItemView;
  baseCurrency: string;
  onDone: () => void;
}) {
  const { data } = useAvailableGoals(true);
  const goals = data?.goals ?? [];

  return (
    <div className="flex flex-col gap-5">
      {goals.length > 0 ? (
        <>
          <AvailableGoalList item={item} baseCurrency={baseCurrency} goals={goals} onDone={onDone} />
          <div className="flex items-center gap-3" aria-hidden="true">
            <span className="h-0.5 flex-1 bg-track" />
            <span className="text-xs font-bold text-muted">o creá una nueva</span>
            <span className="h-0.5 flex-1 bg-track" />
          </div>
        </>
      ) : null}
      <GoalForm item={item} baseCurrency={baseCurrency} onDone={onDone} />
    </div>
  );
}

function AvailableGoalList({
  item,
  baseCurrency,
  goals,
  onDone,
}: {
  item: WishlistItemView;
  baseCurrency: string;
  goals: SavingsGoalView[];
  onDone: () => void;
}) {
  const link = useLinkGoal();
  const money = useDisplayMoney(baseCurrency);
  const [error, setError] = useState<string | null>(null);
  const price = item.priceInBaseCurrency;

  function use(goalId: string) {
    setError(null);
    link.mutate(
      { itemId: item.id, goalId },
      { onSuccess: onDone, onError: (e) => setError(errorMessage(e, "No se pudo usar la meta.")) },
    );
  }

  return (
    <section aria-labelledby={`reuse-${item.id}`} className="flex flex-col gap-3">
      <div>
        <h3 id={`reuse-${item.id}`} className="font-display text-base font-extrabold text-ink">
          Usar una meta que ya tenés
        </h3>
        <p className="text-sm text-muted">Conservás lo que ya ahorraste en ella.</p>
      </div>
      <ul className="flex flex-col gap-2">
        {goals.map((g) => {
          const differs = price !== null && Number(price) !== Number(g.targetAmount);
          return (
            <li
              key={g.id}
              className="flex flex-col gap-2 rounded-card border-pop border-outline bg-surface p-3"
            >
              <div className="min-w-0">
                <p className="break-words font-display text-sm font-extrabold text-ink">{g.name}</p>
                <p className="text-sm text-muted">
                  Ahorrado {money.format(g.saved)} de {money.format(g.targetAmount)}
                </p>
                {differs && price !== null ? (
                  <p className="text-xs text-muted">
                    Tu deseo cuesta {money.format(price)}: después podés ajustar el objetivo en Editar deseo.
                  </p>
                ) : null}
              </div>
              <Button
                variant="plain"
                className="w-full"
                disabled={link.isPending}
                onClick={() => use(g.id)}
              >
                {link.isPending && link.variables?.goalId === g.id ? "Usando…" : "Usar esta meta"}
              </Button>
            </li>
          );
        })}
      </ul>
      {error ? (
        <ErrorText>{error}</ErrorText>
      ) : null}
    </section>
  );
}

export function GoalForm({
  item,
  baseCurrency,
  onDone,
}: {
  item: WishlistItemView;
  baseCurrency: string;
  onDone: () => void;
}) {
  const defaultName = ((item.manual?.title ?? item.product.title) || "Mi deseo").slice(0, 120);
  const [name, setName] = useState(defaultName);
  const [amount, setAmount] = useState(item.priceInBaseCurrency ?? "");
  const [date, setDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const create = useCreateGoalForItem();
  const id = `goal-${item.id}`;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const parsed = createSavingsGoalSchema.safeParse({
      name,
      targetAmount: parseAmount(amount),
      ...(date ? { targetDate: date } : {}),
    });
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0];
      setError(
        field === "name"
          ? "Poné un nombre de hasta 120 caracteres."
          : field === "targetDate"
            ? "Elegí una fecha válida."
            : "Ingresá un monto mayor a 0, con hasta dos decimales.",
      );
      return;
    }
    create.mutate(
      { itemId: item.id, input: parsed.data },
      { onSuccess: onDone, onError: (e) => setError(errorMessage(e, "No se pudo crear la meta.")) },
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
      <Field label="Nombre de la meta" htmlFor={`${id}-name`}>
        <TextInput id={`${id}-name`} value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label={`Cuánto necesitás (${baseCurrency})`} htmlFor={`${id}-amount`}>
        <TextInput
          id={`${id}-amount`}
          inputMode="decimal"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </Field>
      <Field label="Fecha objetivo (opcional)" htmlFor={`${id}-date`}>
        <TextInput id={`${id}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      {error ? (
        <ErrorText>{error}</ErrorText>
      ) : null}
      <FormActions submit="Crear meta" busyLabel="Creando…" busy={create.isPending} onCancel={onDone} />
    </form>
  );
}

/** "A este ritmo llegás en marzo". Se recalcula con cada aporte. */
export function GoalForecastNote({ goal, baseCurrency }: { goal: SavingsGoalView; baseCurrency: string }) {
  const money = useDisplayMoney(baseCurrency);
  const { text } = goalForecast(goal, money.format);
  return text ? <p className="rounded-button bg-track px-3 py-2.5 text-sm font-bold text-ink">{text}</p> : null;
}

export function ContributionForm({
  goalId,
  remaining,
  baseCurrency,
  onDone,
}: {
  goalId: string;
  remaining: string;
  baseCurrency: string;
  onDone: () => void;
}) {
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [error, setError] = useState<string | null>(null);
  const add = useAddContribution();
  const id = `contribution-${goalId}`;

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    const parsed = createContributionSchema.safeParse({
      amount: parseAmount(amount),
      ...(notes.trim() ? { notes: notes.trim() } : {}),
    });
    if (!parsed.success) {
      setError(
        parsed.error.issues[0]?.path[0] === "notes"
          ? "La nota puede tener hasta 500 caracteres."
          : "Ingresá un monto mayor a 0, con hasta dos decimales.",
      );
      return;
    }
    add.mutate(
      { goalId, input: parsed.data },
      { onSuccess: onDone, onError: (e) => setError(errorMessage(e, "No se pudo anotar el aporte.")) },
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
      <Field label="Monto del aporte" htmlFor={`${id}-amount`}>
        <TextInput
          id={`${id}-amount`}
          inputMode="decimal"
          placeholder={`Te faltan ${formatMoney(remaining, baseCurrency)}`}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      </Field>
      <Field label="Nota (opcional)" htmlFor={`${id}-notes`}>
        <TextInput id={`${id}-notes`} value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      {error ? (
        <ErrorText>{error}</ErrorText>
      ) : null}
      <FormActions submit="Aportar" busyLabel="Anotando…" busy={add.isPending} onCancel={onDone} />
    </form>
  );
}

export function ContributionList({ goalId, baseCurrency }: { goalId: string; baseCurrency: string }) {
  const { data, isPending, isError } = useContributions(goalId, true);
  const remove = useRemoveContribution();
  const money = useDisplayMoney(baseCurrency);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  if (isPending) {
    return (
      <p role="status" className="text-sm text-muted">
        Cargando aportes…
      </p>
    );
  }
  if (isError) return <ErrorText>No se pudieron cargar los aportes.</ErrorText>;
  if (data.contributions.length === 0) {
    return <p className="text-sm text-muted">Todavía no anotaste aportes.</p>;
  }

  return (
    <ul className="flex flex-col divide-y-2 divide-outline">
      {data.contributions.map((c) => (
        <li key={c.id} className="flex items-center justify-between gap-2 py-2">
          <div className="min-w-0">
            <p className="font-display text-sm font-extrabold text-ink">{money.format(c.amount)}</p>
            <p className="truncate text-xs text-muted">
              {c.contributionDate ? formatShortDate(c.contributionDate) : ""}
              {c.notes ? ` · ${c.notes}` : ""}
            </p>
          </div>
          {confirmId === c.id ? (
            <div className="flex shrink-0 gap-2">
              <Button
                variant="danger"
                disabled={remove.isPending}
                onClick={() => remove.mutate({ goalId, contributionId: c.id }, { onSuccess: () => setConfirmId(null) })}
              >
                Borrar
              </Button>
              <Button variant="plain" onClick={() => setConfirmId(null)}>
                No
              </Button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmId(c.id)}
              className="min-h-touch shrink-0 px-2 text-sm font-bold text-brand-link underline"
            >
              Quitar
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

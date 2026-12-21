import { useState, type FormEvent } from "react";
import {
  createContributionSchema,
  createSavingsGoalSchema,
  type WishlistItemView,
} from "@finwish/shared-types";
import { ApiError } from "@finwish/api-client";
import { Button, Field, TextInput } from "../../components/ui";
import { formatMoney, formatShortDate } from "../../lib/format";
import {
  useAddContribution,
  useContributions,
  useCreateGoalForItem,
  useRemoveContribution,
  useRemoveGoal,
} from "./goal-hooks";
import { useDisplayMoney } from "./useDisplayMoney";

/** "1.250,50" o "1250.5" → número. Solo para validar; el API recibe el número ya limpio. */
function parseAmount(raw: string): number {
  const text = raw.trim().replace(/\s/g, "");
  // Si hay coma, el punto es separador de miles: "1.250,50" → "1250.50"
  const normalized = text.includes(",") ? text.replace(/\./g, "").replace(",", ".") : text;
  return Number(normalized);
}

const messageOf = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);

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
      { onSuccess: onDone, onError: (e) => setError(messageOf(e, "No se pudo crear la meta.")) },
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
        <p role="alert" className="text-sm font-semibold text-ink">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={create.isPending}>
          {create.isPending ? "Creando…" : "Crear meta"}
        </Button>
        <Button variant="plain" onClick={onDone}>
          Cancelar
        </Button>
      </div>
    </form>
  );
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
      { onSuccess: onDone, onError: (e) => setError(messageOf(e, "No se pudo anotar el aporte.")) },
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
        <p role="alert" className="text-sm font-semibold text-ink">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={add.isPending}>
          {add.isPending ? "Anotando…" : "Anotar aporte"}
        </Button>
        <Button variant="plain" onClick={onDone}>
          Cancelar
        </Button>
      </div>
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
  if (isError) return <p role="alert" className="text-sm font-semibold text-ink">No se pudieron cargar los aportes.</p>;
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

/** "Quitar meta" va en las opciones de la tarjeta: borra la meta y sus aportes, y el deseo se conserva. */
export function RemoveGoalButton({ goalId }: { goalId: string }) {
  const [confirming, setConfirming] = useState(false);
  const remove = useRemoveGoal();
  const [error, setError] = useState<string | null>(null);

  return confirming ? (
    <>
      <Button
        variant="danger"
        className="w-full"
        disabled={remove.isPending}
        onClick={() => remove.mutate(goalId, { onError: (e) => setError(messageOf(e, "No se pudo quitar la meta.")) })}
      >
        Sí, quitar meta y aportes
      </Button>
      <Button variant="plain" className="w-full" onClick={() => setConfirming(false)}>
        Cancelar
      </Button>
      {error ? (
        <p role="alert" className="w-full text-sm font-semibold text-ink">
          {error}
        </p>
      ) : null}
    </>
  ) : (
    <Button variant="plain" className="w-full" onClick={() => setConfirming(true)}>
      Quitar meta
    </Button>
  );
}

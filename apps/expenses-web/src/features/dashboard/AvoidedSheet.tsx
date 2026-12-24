import { useState, type FormEvent } from "react";
import { createContributionSchema, goalForecast, parseAmount, type SavingsGoalView } from "@finwish/shared-types";
import { appHref } from "@finwish/account";
import { errorMessage } from "@finwish/api-client";
import { Button, ErrorText, Field, FormActions, formatMoney, LoadError, Sheet, TextInput } from "@finwish/ui";
import { GoalProgress } from "./GoalCard";
import { goalPercent } from "./goals";
import { useActiveGoals, useAvoidExpense } from "./hooks";

const NOTE_PREFIX = "Gasto evitado";

/** "Gasto evitado": lo que ibas a gastar y no gastaste pasa a una meta. Es una anotación, no mueve dinero. */
export function AvoidedSheet({ currency, onClose }: { currency: string; onClose: () => void }) {
  const goals = useActiveGoals();
  const [done, setDone] = useState<{ goal: SavingsGoalView; before: SavingsGoalView | undefined; amount: string } | null>(null);

  if (done) {
    return (
      <Sheet title="¡Bien ahí!" subtitle={`Sumaste ${formatMoney(done.amount, currency)} a tu meta.`} onClose={onClose}>
        <div role="status" className="flex flex-col gap-2.5 rounded-card border-pop border-outline bg-surface p-3.5">
          <GoalProgress goal={done.goal} currency={currency} />
        </div>
        <Sooner before={done.before} after={done.goal} />
        <Button onClick={onClose}>Listo</Button>
      </Sheet>
    );
  }

  return (
    <Sheet title="Gasto evitado" subtitle="Lo que no gastaste pasa a una de tus metas." onClose={onClose}>
      {goals.isPending ? (
        <p role="status" className="font-semibold text-muted">
          Cargando tus metas…
        </p>
      ) : goals.isError ? (
        <LoadError onRetry={() => void goals.refetch()}>{errorMessage(goals.error, "No pudimos cargar tus metas.")}</LoadError>
      ) : goals.data.length === 0 ? (
        <>
          <p className="text-muted">Todavía no tenés una meta en curso. Creala en un deseo de tu Wishlist y volvé a sumar lo que evitaste.</p>
          <a
            href={appHref("wishlist")}
            className="inline-flex min-h-touch items-center justify-center rounded-button border-pop border-outline bg-brand-pink px-4 font-bold text-on-pink shadow-pop-sm"
          >
            Ir a Wishlist
          </a>
        </>
      ) : (
        <AvoidedForm goals={goals.data} currency={currency} onDone={setDone} onCancel={onClose} />
      )}
    </Sheet>
  );
}

/** "Antes llegabas en abril": el premio de no haber gastado. Solo si la fecha se adelantó de mes. */
function Sooner({ before, after }: { before: SavingsGoalView | undefined; after: SavingsGoalView }) {
  const was = before ? goalForecast(before, String).arrival : null;
  const now = goalForecast(after, String).arrival;
  return was && now && was !== now ? <p className="text-center font-bold text-ink">Antes llegabas {was}. ¡Lo adelantaste!</p> : null;
}

function AvoidedForm({
  goals,
  currency,
  onDone,
  onCancel,
}: {
  goals: SavingsGoalView[];
  currency: string;
  onDone: (result: { goal: SavingsGoalView; before: SavingsGoalView | undefined; amount: string }) => void;
  onCancel: () => void;
}) {
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [goalId, setGoalId] = useState(goals[0]?.id ?? "");
  const [amountError, setAmountError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const avoid = useAvoidExpense();

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setFormError(null);
    const input = createContributionSchema.safeParse({
      amount: parseAmount(amount),
      notes: note.trim() ? `${NOTE_PREFIX}: ${note.trim()}` : NOTE_PREFIX,
    });
    if (!input.success) return setAmountError("Ingresá un monto mayor a 0, con hasta dos decimales.");
    avoid.mutate(
      { goalId, input: input.data },
      {
        onSuccess: ({ goal, contribution }) => {
          navigator.vibrate?.([12, 40, 24]);
          onDone({ goal, before: goals.find((g) => g.id === goalId), amount: contribution.amount });
        },
        onError: (e) => setFormError(errorMessage(e, "No se pudo sumar a la meta.")),
      },
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <Field label={`¿Cuánto no gastaste? (${currency})`} htmlFor="avoided-amount" error={amountError}>
        <TextInput
          id="avoided-amount"
          // El atributo sirve si las metas ya estaban al abrir el <dialog>; `autoFocus`, si llegan con la hoja abierta
          ref={(el) => el?.setAttribute("autofocus", "")}
          autoFocus
          inputMode="decimal"
          autoComplete="off"
          placeholder="0"
          value={amount}
          onChange={(e) => {
            setAmount(e.target.value);
            setAmountError(undefined);
          }}
          aria-invalid={amountError ? true : undefined}
          aria-describedby={amountError ? "avoided-amount-error" : undefined}
          className="h-16 font-display text-[28px] font-extrabold"
        />
      </Field>
      <Field label="¿Qué evitaste? (opcional)" htmlFor="avoided-note">
        <TextInput id="avoided-note" maxLength={200} placeholder="Delivery" value={note} onChange={(e) => setNote(e.target.value)} />
      </Field>
      <fieldset className="min-w-0">
        <legend className="mb-1.5 font-semibold text-ink">¿A qué meta va?</legend>
        <div className="flex max-h-[232px] flex-col gap-2 overflow-y-auto p-1">
          {goals.map((goal) => {
            const active = goal.id === goalId;
            return (
              <label
                key={goal.id}
                className={`flex min-h-[52px] shrink-0 cursor-pointer items-center justify-between gap-3 rounded-button border-pop border-outline px-3 py-1.5 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand-purple ${active ? "bg-brand-pink text-on-pink" : "bg-surface text-ink"}`}
              >
                <input
                  type="radio"
                  name="avoided-goal"
                  value={goal.id}
                  checked={active}
                  onChange={() => setGoalId(goal.id)}
                  className="sr-only"
                />
                <span className="line-clamp-2 min-w-0 break-words text-sm font-bold leading-tight">{goal.name}</span>
                <span className="shrink-0 text-sm font-bold tabular-nums">{goalPercent(goal)} %</span>
              </label>
            );
          })}
        </div>
      </fieldset>
      {formError ? <ErrorText>{formError}</ErrorText> : null}
      <FormActions submit="Sumar" busyLabel="Sumando…" busy={avoid.isPending} onCancel={onCancel} />
    </form>
  );
}

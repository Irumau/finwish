import { useState, type FormEvent } from "react";
import {
  WISHLIST_PRIORITIES,
  updateSavingsGoalSchema,
  updateWishlistItemSchema,
  type UpdateSavingsGoalInput,
  type UpdateWishlistItemInput,
  type WishlistItemView,
} from "@finwish/shared-types";
import { ApiError } from "@finwish/api-client";
import { Button, Field, Select, TextArea, TextInput } from "../../components/ui";
import { useAuth } from "../../store/auth";
import { useUpdateGoal } from "./goal-hooks";
import { useUpdateItem } from "./hooks";

const PRIORITY_LABELS: Record<(typeof WISHLIST_PRIORITIES)[number], string> = {
  LOW: "Baja",
  MEDIUM: "Media",
  HIGH: "Alta",
};

/** "1.250,50" o "1250.5" → número (solo para validar; el API recibe el número ya limpio). */
function parseAmount(raw: string): number {
  const text = raw.trim().replace(/\s/g, "");
  return Number(text.includes(",") ? text.replace(/\./g, "").replace(",", ".") : text);
}

/** Los importes llegan como "100.00": se comparan como número para no marcar cambios que no lo son. */
const sameAmount = (a: string | null, b: number | null) => (a === null ? b === null : b !== null && Number(a) === b);
const day = (value: string | null) => (value ? value.slice(0, 10) : "");

/**
 * Edita los datos del deseo (prioridad, notas, precio deseado, fecha) y, si tiene meta de ahorro,
 * también su nombre, objetivo y fecha. Solo se envía lo que cambió, y se valida con los schemas del API.
 */
export function EditItemForm({
  item,
  baseCurrency,
  onDone,
}: {
  item: WishlistItemView;
  baseCurrency: string;
  onDone: () => void;
}) {
  const { goal } = item;
  const alerts = useAuth((s) => s.user?.priceAlertsEmail ?? false);
  const [priority, setPriority] = useState(item.priority);
  const [notes, setNotes] = useState(item.notes ?? "");
  const [desired, setDesired] = useState(item.desiredPrice ?? "");
  const [date, setDate] = useState(day(item.targetDate));
  const [goalName, setGoalName] = useState(goal?.name ?? "");
  const [goalAmount, setGoalAmount] = useState(goal?.targetAmount ?? "");
  const [goalDate, setGoalDate] = useState(day(goal?.targetDate ?? null));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const updateItem = useUpdateItem();
  const updateGoal = useUpdateGoal();
  const id = `edit-${item.id}`;

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const desiredNumber = desired.trim() === "" ? null : parseAmount(desired);
    const itemPatch: UpdateWishlistItemInput = {};
    if (priority !== item.priority) itemPatch.priority = priority;
    if (notes.trim() !== (item.notes ?? "")) itemPatch.notes = notes.trim() === "" ? null : notes.trim();
    if (!sameAmount(item.desiredPrice, desiredNumber)) itemPatch.desiredPrice = desiredNumber;
    if (date !== day(item.targetDate)) itemPatch.targetDate = date === "" ? null : date;

    const goalPatch: UpdateSavingsGoalInput = {};
    if (goal) {
      if (goalName.trim() !== goal.name) goalPatch.name = goalName.trim();
      const amount = parseAmount(goalAmount);
      if (!sameAmount(goal.targetAmount, amount)) goalPatch.targetAmount = amount;
      if (goalDate !== day(goal.targetDate)) goalPatch.targetDate = goalDate === "" ? null : goalDate;
    }

    const hasItemChanges = Object.keys(itemPatch).length > 0;
    const hasGoalChanges = Object.keys(goalPatch).length > 0;
    if (!hasItemChanges && !hasGoalChanges) return onDone();

    const itemCheck = hasItemChanges ? updateWishlistItemSchema.safeParse(itemPatch) : null;
    if (itemCheck && !itemCheck.success) {
      const field = itemCheck.error.issues[0]?.path[0];
      setError(
        field === "desiredPrice"
          ? "El precio deseado tiene que ser mayor a 0, con hasta dos decimales."
          : field === "notes"
            ? "Las notas pueden tener hasta 1000 caracteres."
            : "Revisá la fecha objetivo.",
      );
      return;
    }
    const goalCheck = hasGoalChanges ? updateSavingsGoalSchema.safeParse(goalPatch) : null;
    if (goalCheck && !goalCheck.success) {
      const field = goalCheck.error.issues[0]?.path[0];
      setError(
        field === "name"
          ? "El nombre de la meta no puede estar vacío (hasta 120 caracteres)."
          : field === "targetAmount"
            ? "El objetivo de la meta tiene que ser mayor a 0, con hasta dos decimales."
            : "Revisá la fecha de la meta.",
      );
      return;
    }

    setBusy(true);
    try {
      if (itemCheck?.success) await updateItem.mutateAsync({ id: item.id, input: itemCheck.data });
      if (goal && goalCheck?.success) await updateGoal.mutateAsync({ goalId: goal.id, input: goalCheck.data });
      onDone();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "No se pudieron guardar los cambios.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
      <Field label="Prioridad" htmlFor={`${id}-priority`}>
        <Select
          id={`${id}-priority`}
          value={priority}
          onChange={(e) => setPriority(e.target.value as typeof priority)}
        >
          {WISHLIST_PRIORITIES.map((p) => (
            <option key={p} value={p}>
              {PRIORITY_LABELS[p]}
            </option>
          ))}
        </Select>
      </Field>
      <Field label={`Precio que querés pagar, en ${baseCurrency} (opcional)`} htmlFor={`${id}-desired`}>
        <TextInput id={`${id}-desired`} inputMode="decimal" value={desired} onChange={(e) => setDesired(e.target.value)} aria-describedby={`${id}-desired-hint`} />
        <p id={`${id}-desired-hint`} className="text-xs text-muted">
          {alerts ? "Te avisamos por correo cuando llegue a este precio." : "Los avisos por correo están apagados en tu perfil."}
        </p>
      </Field>
      <Field label="Fecha en la que lo querés (opcional)" htmlFor={`${id}-date`}>
        <TextInput id={`${id}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <Field label="Notas (opcional)" htmlFor={`${id}-notes`}>
        <TextArea id={`${id}-notes`} value={notes} maxLength={1000} onChange={(e) => setNotes(e.target.value)} />
      </Field>

      {goal ? (
        <fieldset className="flex flex-col gap-3 rounded-button border-pop border-outline bg-track p-3">
          <legend className="px-1 font-bold text-ink">Meta de ahorro</legend>
          <Field label="Nombre" htmlFor={`${id}-goal-name`}>
            <TextInput id={`${id}-goal-name`} value={goalName} maxLength={120} onChange={(e) => setGoalName(e.target.value)} />
          </Field>
          <Field label={`Objetivo en ${baseCurrency}`} htmlFor={`${id}-goal-amount`}>
            <TextInput
              id={`${id}-goal-amount`}
              inputMode="decimal"
              value={goalAmount}
              onChange={(e) => setGoalAmount(e.target.value)}
            />
          </Field>
          <Field label="Fecha de la meta (opcional)" htmlFor={`${id}-goal-date`}>
            <TextInput id={`${id}-goal-date`} type="date" value={goalDate} onChange={(e) => setGoalDate(e.target.value)} />
          </Field>
        </fieldset>
      ) : null}

      {error ? (
        <p role="alert" className="text-sm font-semibold text-ink">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={busy}>
          {busy ? "Guardando…" : "Guardar cambios"}
        </Button>
        <Button variant="plain" onClick={onDone}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

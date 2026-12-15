import { useState, type FormEvent } from "react";
import {
  SUPPORTED_CURRENCIES,
  manualProductDataSchema,
  type WishlistItemView,
} from "@finwish/shared-types";
import { ApiError } from "@finwish/api-client";
import { Button, Field, Select, TextInput } from "../../components/ui";
import { useSetManualData } from "./hooks";

/**
 * Formulario para cargar el precio a mano cuando la tienda no deja leerlo.
 * Valida con el MISMO schema que valida el API (manualProductDataSchema): lo que acá
 * pasa, el servidor lo acepta, y si cambia la regla cambia en un solo lugar.
 */
export function ManualPriceForm({
  item,
  baseCurrency,
  onDone,
}: {
  item: WishlistItemView;
  baseCurrency: string;
  onDone: () => void;
}) {
  const [title, setTitle] = useState(item.manual?.title ?? "");
  const [price, setPrice] = useState(item.manual?.price ?? "");
  const [currency, setCurrency] = useState(item.manual?.currency ?? baseCurrency);
  const [error, setError] = useState<string | null>(null);
  const save = useSetManualData();

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    const parsed = manualProductDataSchema.safeParse({
      title: title.trim() || undefined,
      price: Number(price.replace(",", ".")),
      currency,
    });
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0];
      setError(
        field === "title"
          ? "El título puede tener hasta 500 caracteres."
          : "Ingresá un precio mayor a 0, con hasta dos decimales.",
      );
      return;
    }

    save.mutate(
      { id: item.id, input: parsed.data },
      {
        onSuccess: onDone,
        onError: (e) => setError(e instanceof ApiError ? e.message : "No se pudo guardar el precio."),
      },
    );
  }

  const id = `manual-${item.id}`;
  return (
    <form onSubmit={onSubmit} className="mt-4 flex flex-col gap-3 border-t-pop border-outline pt-4" noValidate>
      <Field label="Título (opcional)" htmlFor={`${id}-title`}>
        <TextInput
          id={`${id}-title`}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Cómo querés llamarlo"
        />
      </Field>
      <div className="grid grid-cols-[1fr_auto] gap-3">
        <Field label="Precio" htmlFor={`${id}-price`} error={error ?? undefined}>
          <TextInput
            id={`${id}-price`}
            inputMode="decimal"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            placeholder="12500,50"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${id}-price-error` : undefined}
          />
        </Field>
        <Field label="Moneda" htmlFor={`${id}-currency`}>
          <Select id={`${id}-currency`} value={currency} onChange={(e) => setCurrency(e.target.value)}>
            {SUPPORTED_CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="flex gap-3">
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? "Guardando…" : "Guardar precio"}
        </Button>
        <Button variant="plain" onClick={onDone}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

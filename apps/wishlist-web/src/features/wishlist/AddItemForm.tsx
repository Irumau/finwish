import { useState, type FormEvent } from "react";
import { createWishlistItemSchema } from "@finwish/shared-types";
import { ApiError } from "@finwish/api-client";
import { Button, TextInput } from "../../components/ui";
import { useAddItem } from "./hooks";

/** Pegás el enlace y listo: título, imagen y precio los busca el worker en segundo plano. */
export function AddItemForm() {
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const add = useAddItem();

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError(null);

    // Se reutiliza el campo `url` del schema que valida el API.
    const parsed = createWishlistItemSchema.shape.url.safeParse(url.trim());
    if (!parsed.success) {
      setError("Pegá un enlace completo, que empiece con https://");
      return;
    }

    add.mutate(parsed.data, {
      onSuccess: () => setUrl(""),
      onError: (e) => setError(e instanceof ApiError ? e.message : "No se pudo agregar el producto."),
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-2">
      <label htmlFor="add-url" className="font-semibold text-white">
        Enlace del producto
      </label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <TextInput
          id="add-url"
          type="url"
          inputMode="url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://www.mercadolibre.com.ar/…"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "add-url-error" : undefined}
        />
        <Button type="submit" disabled={add.isPending} className="shrink-0">
          {add.isPending ? "Agregando…" : "Agregar"}
        </Button>
      </div>
      {error ? (
        <p id="add-url-error" role="alert" className="rounded-chip bg-surface px-3 py-1.5 text-sm font-semibold text-ink">
          {error}
        </p>
      ) : null}
    </form>
  );
}

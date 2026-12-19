import { useState, type FormEvent } from "react";
import { createWishlistItemSchema } from "@finwish/shared-types";
import { ApiError } from "@finwish/api-client";
import { useAddItem } from "./hooks";

/**
 * Campo de enlace dentro de la banda morada: píldora blanca con botón rosado.
 * Los colores son fijos (no cambian con el tema) porque siempre van sobre la banda.
 */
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
      <div className="flex h-14 items-center gap-2 rounded-button border-pop border-[#1B1033] bg-white pl-4 pr-1.5 shadow-[4px_4px_0_#1B1033]">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#5B2BD1"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="shrink-0"
        >
          <path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" />
        </svg>
        <label htmlFor="add-url" className="sr-only">
          Pegar enlace de producto
        </label>
        <input
          id="add-url"
          type="url"
          inputMode="url"
          autoComplete="off"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="Pegá un enlace y lo guardo"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "add-url-error" : undefined}
          className="min-w-0 flex-1 bg-transparent text-[15px] font-semibold text-[#1B1033] placeholder:text-[#4A3F66]"
        />
        <button
          type="submit"
          disabled={add.isPending}
          className="h-11 shrink-0 rounded-chip border-pop border-[#1B1033] bg-[#FF6FB5] px-4 text-sm font-bold text-[#1B1033] transition-[filter] disabled:opacity-60 enabled:hover:brightness-95 active:translate-x-[2px] active:translate-y-[2px]"
        >
          {add.isPending ? "Añadiendo…" : "Añadir"}
        </button>
      </div>
      {error ? (
        <p id="add-url-error" role="alert" className="rounded-chip bg-white px-3 py-1.5 text-sm font-semibold text-[#1B1033]">
          {error}
        </p>
      ) : null}
    </form>
  );
}

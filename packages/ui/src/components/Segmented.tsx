import type { KeyboardEvent, ReactNode } from "react";

const SEGMENT_TRACK = "grid gap-1 rounded-button border-pop border-outline bg-track p-1";
const segmentLook = (active: boolean) =>
  active ? "border-outline bg-brand-pink text-on-pink" : "hover-soft border-transparent text-muted";

/**
 * Elegir UNA opción entre pocas, con el mismo aspecto que `SegmentedTabs`. Son <input type="radio"> reales (ocultos
 * con sr-only): el teclado y los lectores de pantalla los resuelve el navegador. Para cambiar de panel, usar `SegmentedTabs`.
 */
export function SegmentedChoice<T extends string>({
  value,
  onChange,
  options,
  legend,
  hideLegend = false,
  name,
}: {
  value: T;
  onChange: (next: T) => void;
  options: ReadonlyArray<{ value: T; label: string }>;
  legend: string;
  /** Cuando las opciones se explican solas ("Gasto / Ingreso"), el título queda solo para lectores de pantalla. */
  hideLegend?: boolean;
  name: string;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className={hideLegend ? "sr-only" : "mb-1.5 font-semibold text-ink"}>{legend}</legend>
      {/* `auto` y no `1fr`: cada opción arranca del ancho de su texto, así la más larga entra a 320 px */}
      <div style={{ gridTemplateColumns: `repeat(${options.length}, auto)` }} className={SEGMENT_TRACK}>
        {options.map((option) => (
          <label
            key={option.value}
            className={`flex min-h-touch cursor-pointer items-center justify-center rounded-chip border-pop px-1 text-center text-sm font-bold has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-purple ${segmentLook(option.value === value)}`}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={option.value === value}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/**
 * Selector de pestañas del estilo Pop (Entrar / Crear cuenta, Pendientes / Comprados): una pastilla en un riel
 * `track` con borde grueso; la pestaña activa se pinta de rosa. Es una lista de pestañas real (role="tablist"):
 * flechas izquierda/derecha para moverse, Inicio/Fin para ir a los extremos, y solo la activa entra con Tab.
 * Cada pestaña mide al menos 44 px de alto. El panel que controla debe llevar `id={`${idPrefix}-panel`}`.
 */
export function SegmentedTabs<T extends string>({
  value,
  onChange,
  options,
  label,
  idPrefix,
  className = "",
}: {
  value: T;
  onChange: (next: T) => void;
  options: ReadonlyArray<{ value: T; label: ReactNode }>;
  label: string;
  idPrefix: string;
  className?: string;
}) {
  const move = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const last = options.length - 1;
    const target =
      event.key === "ArrowRight" ? (index === last ? 0 : index + 1)
      : event.key === "ArrowLeft" ? (index === 0 ? last : index - 1)
      : event.key === "Home" ? 0
      : event.key === "End" ? last
      : null;
    const next = target === null ? undefined : options[target];
    if (!next) return;
    event.preventDefault();
    onChange(next.value);
    document.getElementById(`${idPrefix}-tab-${next.value}`)?.focus();
  };

  return (
    <div
      role="tablist"
      aria-label={label}
      style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}
      className={`${SEGMENT_TRACK} ${className}`}
    >
      {options.map((option, index) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            id={`${idPrefix}-tab-${option.value}`}
            type="button"
            role="tab"
            aria-selected={active}
            aria-controls={`${idPrefix}-panel`}
            tabIndex={active ? 0 : -1}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => move(event, index)}
            className={`min-h-touch rounded-chip border-pop px-1 text-sm font-bold outline-offset-2 focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-purple ${segmentLook(active)}`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

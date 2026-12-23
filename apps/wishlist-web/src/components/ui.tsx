import type {
  AnchorHTMLAttributes,
  TextareaHTMLAttributes,
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  KeyboardEvent,
  ReactNode,
  SelectHTMLAttributes,
} from "react";

/** Piezas mínimas del estilo Pop: borde grueso, sombra dura y "presionado" al hacer clic. */
const base =
  "pop-lift inline-flex min-h-touch items-center justify-center gap-2 rounded-button border-pop border-outline px-4 font-bold transition-[transform,box-shadow] disabled:cursor-not-allowed disabled:opacity-60 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none";

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "plain" | "danger" }) {
  const styles = {
    primary: "bg-brand-pink text-on-pink shadow-pop-sm",
    plain: "bg-surface text-ink shadow-pop-sm",
    danger: "bg-semaphore-red text-on-pink shadow-pop-sm",
  }[variant];
  return <button type="button" className={`${base} ${styles} ${className}`} {...props} />;
}

/** Enlace con aspecto de botón (por ejemplo "Ver en la tienda"). */
export function LinkButton({ className = "", ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a className={`${base} bg-surface text-ink shadow-pop-sm ${className}`} {...props} />;
}

const field =
  "min-h-touch w-full rounded-button border-pop border-outline bg-surface px-3 text-ink placeholder:text-muted aria-[invalid=true]:border-semaphore-red";

export function TextInput({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={`${field} ${className}`} {...props} />;
}

export function TextArea({ className = "", ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={`${field} min-h-[88px] resize-y py-2 ${className}`} {...props} />;
}

/**
 * Desplegable con el estilo de la app: se quita el aspecto nativo del navegador (la flecha gris/blanca) y se dibuja
 * una flecha propia sobre un recuadro del color de la pista (`track`), que cambia con el tema claro/oscuro.
 * El menú de opciones lo sigue dibujando el navegador, pero con los colores del tema (ver `color-scheme` en theme.css).
 */
export function Select({ className = "", children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className="relative">
      <select className={`${field} cursor-pointer appearance-none pr-12 disabled:cursor-not-allowed disabled:opacity-60 ${className}`} {...props}>
        {children}
      </select>
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-1.5 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-chip bg-track text-ink"
      >
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </span>
    </div>
  );
}

/** Etiqueta + control + mensaje de error asociado (para lectores de pantalla). */
export function Field({
  label,
  error,
  htmlFor,
  children,
}: {
  label: string;
  error?: string | undefined;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={htmlFor} className="font-semibold text-ink">
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} role="alert" className="text-sm font-semibold text-ink">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Casilla de verificación con el estilo Pop: borde grueso, caja con esquinas del chip y tilde sobre rosa al marcarla.
 * Es un <input> real (oculto con sr-only) para conservar teclado, foco y lectores de pantalla; la fila entera es
 * la zona de toque (mín. 44 px).
 */
export function Checkbox({
  children,
  className = "",
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { children: ReactNode }) {
  return (
    <label
      className={`flex min-h-touch cursor-pointer items-start gap-3 rounded-button border-pop border-outline bg-surface p-3 text-sm font-semibold text-ink has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60 ${className}`}
    >
      <input type="checkbox" className="peer sr-only" {...props} />
      <span
        aria-hidden="true"
        className="mt-px flex h-6 w-6 shrink-0 items-center justify-center rounded-[8px] border-pop border-outline bg-track text-on-pink transition-colors peer-checked:bg-brand-pink peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-purple [&>svg]:scale-0 peer-checked:[&>svg]:scale-100"
      >
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="transition-transform"
        >
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      </span>
      <span className="min-w-0">{children}</span>
    </label>
  );
}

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
  name,
}: {
  value: T;
  onChange: (next: T) => void;
  options: ReadonlyArray<{ value: T; label: string }>;
  legend: string;
  name: string;
}) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 font-semibold text-ink">{legend}</legend>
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

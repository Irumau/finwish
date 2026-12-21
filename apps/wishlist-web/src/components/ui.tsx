import type {
  AnchorHTMLAttributes,
  TextareaHTMLAttributes,
  ButtonHTMLAttributes,
  InputHTMLAttributes,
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

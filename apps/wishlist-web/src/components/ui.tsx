import type {
  AnchorHTMLAttributes,
  ButtonHTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
} from "react";

/** Piezas mínimas del estilo Pop: borde grueso, sombra dura y "presionado" al hacer clic. */
const base =
  "inline-flex min-h-touch items-center justify-center gap-2 rounded-button border-pop border-outline px-4 font-bold transition-transform disabled:cursor-not-allowed disabled:opacity-60 active:translate-x-[2px] active:translate-y-[2px] active:shadow-none";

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

export function Select({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return <select className={`${field} ${className}`} {...props} />;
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

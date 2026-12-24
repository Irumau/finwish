import type { AnchorHTMLAttributes, ButtonHTMLAttributes } from "react";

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

/** Aspecto de botón para el `Link` del router, que no puede vivir en este paquete. */
export const linkButtonClass = `${base} bg-surface text-ink shadow-pop-sm`;

/** Enlace con aspecto de botón (por ejemplo "Ver en la tienda"). */
export function LinkButton({ className = "", ...props }: AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a className={`${linkButtonClass} ${className}`} {...props} />;
}

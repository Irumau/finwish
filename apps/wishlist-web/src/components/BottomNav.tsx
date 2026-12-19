import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";

/**
 * Navegación inferior (mobile first). En pantallas anchas pasa a ser una barra flotante centrada.
 * Hoy tiene Wishlist y Perfil; Inicio y Registros se suman cuando exista la app de gastos.
 */
const icon = (children: ReactNode, fill = false) => (
  <svg
    width="22"
    height="22"
    viewBox="0 0 24 24"
    fill={fill ? "currentColor" : "none"}
    stroke="currentColor"
    strokeWidth="2.2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

const ITEMS = [
  {
    to: "/",
    label: "Wishlist",
    icon: icon(<path d="M12 21s-7-4.6-9.3-9A5.4 5.4 0 0 1 12 6a5.4 5.4 0 0 1 9.3 6c-2.3 4.4-9.3 9-9.3 9z" />),
  },
  {
    to: "/perfil",
    label: "Perfil",
    icon: icon(
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21c1-4 4.5-6 8-6s7 2 8 6" />
      </>,
    ),
  },
];

export function BottomNav() {
  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-10 flex items-center justify-center gap-6 border-t-pop border-outline bg-nav px-2.5 pb-[max(8px,env(safe-area-inset-bottom))] pt-2 md:inset-x-auto md:bottom-4 md:left-1/2 md:-translate-x-1/2 md:rounded-card md:border-pop md:px-6 md:pb-2 md:shadow-pop"
    >
      {ITEMS.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end
          className={({ isActive }) =>
            `flex h-14 min-w-[96px] flex-col items-center justify-center gap-0.5 rounded-button border-pop text-[11px] font-bold ${
              isActive ? "border-outline bg-brand-pink text-on-pink" : "hover-soft border-transparent text-muted"
            }`
          }
        >
          {item.icon}
          {item.label}
        </NavLink>
      ))}
    </nav>
  );
}

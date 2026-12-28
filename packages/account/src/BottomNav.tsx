import type { ReactNode } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { Avatar, CountBadge } from "@finwish/ui";
import { appHref, useAppName, type AppName } from "./apps";
import { useUnreadCount } from "./notifications";
import { useAuth } from "./store";

/**
 * Navegación inferior, la misma en las dos apps (mobile first; en pantallas anchas es una barra flotante centrada).
 * Lo que es de esta app usa el router; lo de la otra es un enlace normal: la sesión es compartida, así que se
 * llega con la cuenta abierta.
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

/** `app`: a cuál pertenece la pantalla; sin `app`, la tienen las dos. `also`: otra pantalla a la que se entra desde esta. */
const ITEMS: ReadonlyArray<{ app?: AppName; to: string; also?: string; label: string; icon: ReactNode }> = [
  {
    app: "expenses",
    to: "/",
    also: "/presupuesto",
    label: "Inicio",
    icon: icon(<path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />),
  },
  {
    app: "expenses",
    to: "/registros",
    label: "Registros",
    icon: icon(<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />),
  },
  {
    app: "wishlist",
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

const look = (active: boolean) =>
  `flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-button border-pop text-[11px] font-bold md:min-w-[96px] ${
    active ? "border-outline bg-brand-pink text-on-pink" : "hover-soft border-transparent text-muted"
  }`;

export function BottomNav() {
  const app = useAppName();
  const { pathname } = useLocation();
  const unread = useUnreadCount();
  const user = useAuth((s) => s.user);
  // Con foto, "Perfil" la muestra en vez del dibujo
  const face = user?.avatarUrl ? <Avatar url={user.avatarUrl} name={`${user.firstName} ${user.lastName}`} size={24} /> : null;
  const content = (item: (typeof ITEMS)[number]) => (
    <>
      <span className="relative">
        {item.to === "/perfil" && face ? face : item.icon}
        {item.app === "wishlist" ? <CountBadge count={unread} className="-right-4 -top-1.5" /> : null}
      </span>
      {item.label}
      {item.app === "wishlist" && unread > 0 ? <span className="sr-only">: {unread === 1 ? "1 aviso nuevo" : `${unread} avisos nuevos`}</span> : null}
    </>
  );
  return (
    <nav
      aria-label="Principal"
      className="fixed inset-x-0 bottom-0 z-10 flex items-center justify-center gap-1 border-t-pop border-outline bg-nav px-2.5 pb-[max(8px,env(safe-area-inset-bottom))] pt-2 md:inset-x-auto md:bottom-4 md:left-1/2 md:-translate-x-1/2 md:gap-3 md:rounded-card md:border-pop md:px-3 md:pb-2 md:shadow-pop"
    >
      {ITEMS.map((item) =>
        item.app && item.app !== app ? (
          <a key={item.label} href={appHref(item.app, item.to)} className={look(false)}>
            {content(item)}
          </a>
        ) : (
          <NavLink key={item.label} to={item.to} end={item.to === "/"} className={({ isActive }) => look(isActive || pathname === item.also)}>
            {content(item)}
          </NavLink>
        ),
      )}
    </nav>
  );
}

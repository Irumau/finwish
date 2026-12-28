import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { isGoogleShoppingUrl, NOTIFICATIONS_DAYS, priceDropPercent, type NotificationView } from "@finwish/shared-types";
import { ArrowDownIcon, BellIcon, Button, Chip, CloseIcon, CountBadge, ErrorText, ExternalIcon, formatMoney, hostnameOf, LinkButton, LoadError, Sheet } from "@finwish/ui";
import { useAuth, useDismissNotifications, useMarkNotificationsRead, useNotifications, useUnreadCount } from "@finwish/account";
import { ProductImage } from "../../components/ProductImage";

/** Campana de la wishlist: abre la bandeja de avisos de precio. `onShowItem` lleva a la tarjeta del deseo. */
export function AlertsBell({ onShowItem }: { onShowItem: (itemId: string) => void }) {
  const [open, setOpen] = useState(false);
  const unread = useUnreadCount();
  return (
    <>
      <button
        type="button"
        aria-label={unread > 0 ? `Avisos de precio: ${unread} sin ver` : "Avisos de precio"}
        onClick={() => setOpen(true)}
        className="pop-lift relative inline-flex h-12 w-12 items-center justify-center rounded-button border-pop border-outline bg-surface text-ink shadow-pop-sm transition-[transform,box-shadow] active:translate-x-[2px] active:translate-y-[2px] active:shadow-none focus-visible:outline-white"
      >
        <BellIcon size={22} />
        <CountBadge count={unread} className="-right-2 -top-2" />
      </button>
      {open ? (
        <AlertsSheet
          onClose={() => setOpen(false)}
          onShowItem={(itemId) => {
            setOpen(false);
            onShowItem(itemId);
          }}
        />
      ) : null}
    </>
  );
}

function AlertsSheet({ onClose, onShowItem }: { onClose: () => void; onShowItem: (itemId: string) => void }) {
  const { data, isError, refetch } = useNotifications();
  const [cleared, setCleared] = useState(false);
  const dismiss = useDismissNotifications();
  return (
    <Sheet title="Avisos de precio" onClose={onClose}>
      {data ? (
        data.notifications.length > 0 ? (
          <AlertList
            notifications={data.notifications}
            onShowItem={onShowItem}
            onDismiss={(ids) => {
              setCleared(true);
              dismiss.mutate(ids);
            }}
          />
        ) : cleared ? (
          <p role="status" className="text-sm font-semibold text-ink">
            Listo, no te quedan avisos.
          </p>
        ) : (
          <NoAlerts />
        )
      ) : isError ? (
        <LoadError onRetry={() => void refetch()}>No pudimos cargar tus avisos.</LoadError>
      ) : (
        <p role="status" className="text-sm font-semibold text-muted">
          Cargando tus avisos…
        </p>
      )}
      {dismiss.isError ? <ErrorText>No se pudo borrar. Probá de nuevo.</ErrorText> : null}
    </Sheet>
  );
}

function NoAlerts() {
  const byEmail = useAuth((s) => s.user?.priceAlertsEmail);
  return (
    <div className="flex flex-col gap-2 rounded-button border-pop border-dashed border-outline bg-track p-4">
      <p className="font-bold text-ink">No tenés avisos</p>
      <p className="text-sm text-ink">
        Revisamos tus deseos una vez por día. Cuando uno baje 3 % o más, o llegue al precio que querés pagar, lo vas a ver acá
        {byEmail ? " y en tu correo." : "."}
      </p>
      {byEmail ? null : (
        <Link to="/perfil" className="inline-flex min-h-touch items-center self-start font-bold text-brand-link underline">
          Avisarme también por correo
        </Link>
      )}
    </div>
  );
}

function AlertList({
  notifications,
  onShowItem,
  onDismiss,
}: {
  notifications: NotificationView[];
  onShowItem: (itemId: string) => void;
  onDismiss: (ids: string[]) => void;
}) {
  const list = useRef<HTMLUListElement>(null);
  // Al abrirla ya cuentan como vistos, pero siguen marcados como nuevos hasta cerrarla
  const [fresh] = useState(() => notifications.filter((n) => !n.read).map((n) => n.id));
  const { mutate: markRead } = useMarkNotificationsRead();
  useEffect(() => {
    if (fresh.length > 0) markRead(fresh);
  }, [fresh, markRead]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-h-touch items-center justify-between gap-3">
        <p className="text-sm text-muted">Se borran solos a los {NOTIFICATIONS_DAYS} días.</p>
        {notifications.length > 1 ? (
          <button
            type="button"
            onClick={() => onDismiss(notifications.map((n) => n.id))}
            className="hover-soft -mr-2 min-h-touch shrink-0 rounded-chip px-2 text-sm font-bold text-brand-link"
          >
            Borrar todos
          </button>
        ) : null}
      </div>
      <ul ref={list} tabIndex={-1} aria-label="Avisos" className="flex flex-col gap-3 outline-none">
        {notifications.map((n) => (
          <AlertRow
            key={n.id}
            alert={n}
            isNew={fresh.includes(n.id)}
            onShowItem={onShowItem}
            onDismiss={() => {
              // La X que tenía el foco desaparece: sin esto, quien usa el teclado volvería a empezar desde arriba
              list.current?.focus({ preventScroll: true });
              onDismiss([n.id]);
            }}
          />
        ))}
      </ul>
    </div>
  );
}

const dayOf = (date: string) => {
  const day = new Date(date);
  const today = new Date();
  const days = Math.round((new Date(today).setHours(0, 0, 0, 0) - new Date(day).setHours(0, 0, 0, 0)) / 86_400_000);
  if (days <= 0) return "Hoy";
  return days === 1 ? "Ayer" : day.toLocaleDateString("es-AR", { day: "numeric", month: "long" });
};

function AlertRow({
  alert,
  isNew,
  onShowItem,
  onDismiss,
}: {
  alert: NotificationView;
  isNew: boolean;
  onShowItem: (itemId: string) => void;
  onDismiss: () => void;
}) {
  const title = alert.title ?? hostnameOf(alert.url);
  const { price, currency, savedPrice, currentPrice } = alert;
  const drop = priceDropPercent(savedPrice === null ? null : Number(savedPrice), Number(price));
  const reason = alert.kind === "TARGET" ? "Llegó al precio que querías" : drop !== null ? `Bajó ${drop} %` : "Bajó de precio";
  // El aviso cuenta lo que pasó ese día: si el precio ya es otro, se dice
  const changed = currentPrice !== null && Number(currentPrice) !== Number(price);

  return (
    <li className="flex flex-col gap-3 rounded-card border-pop border-outline bg-surface p-3">
      <div className="flex gap-3">
        <ProductImage src={alert.imageUrl} className="h-20 w-20 rounded-chip" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="-mb-3 -mr-2 -mt-2 flex items-start justify-between gap-2">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-2 text-xs font-semibold text-muted">
              {isNew ? <span className="font-bold text-brand-link">Nuevo</span> : null}
              {dayOf(alert.createdAt)}
            </p>
            <button
              type="button"
              aria-label={`Borrar el aviso de ${title}`}
              onClick={onDismiss}
              className="hover-soft inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-chip text-muted"
            >
              <CloseIcon size={18} />
            </button>
          </div>
          <h3 className="line-clamp-2 break-words text-sm font-bold leading-tight text-ink">{title}</h3>
          <Chip tone="green" className="self-start [&>svg]:shrink-0">
            <ArrowDownIcon size={12} />
            {reason}
          </Chip>
          <p className="break-words font-display text-base font-extrabold leading-tight text-ink">{formatMoney(price, currency)}</p>
          {savedPrice !== null && Number(savedPrice) > Number(price) ? (
            <p className="text-xs text-muted">Cuando lo guardaste: {formatMoney(savedPrice, currency)}</p>
          ) : null}
          {changed ? <p className="text-xs font-semibold text-ink">Ahora está a {formatMoney(currentPrice, currency)}</p> : null}
        </div>
      </div>
      <div className="flex flex-col gap-2 min-[380px]:flex-row">
        <Button variant="plain" className="!px-2 text-sm min-[380px]:flex-1" onClick={() => onShowItem(alert.itemId)}>
          Ver en mi lista
        </Button>
        <LinkButton href={alert.url} target="_blank" rel="noreferrer noopener" className="!px-2 text-sm min-[380px]:flex-1">
          {isGoogleShoppingUrl(alert.url) ? "Ver oferta" : "Ver en la tienda"}
          <ExternalIcon size={16} />
        </LinkButton>
      </div>
    </li>
  );
}

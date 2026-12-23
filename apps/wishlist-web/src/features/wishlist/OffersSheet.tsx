import { useState } from "react";
import { isGoogleShoppingUrl, isImportStore, productIdentity, type OffersSummary, type RelatedOfferView, type WishlistItemView } from "@finwish/shared-types";
import { ApiError } from "@finwish/api-client";
import { Button, Checkbox, LinkButton } from "../../components/ui";
import { ProductImage } from "../../components/ProductImage";
import { Sheet } from "../../components/Sheet";
import { formatMoney, hostnameOf } from "../../lib/format";
import { useAdoptOffer, useOffers, useWishlistItems } from "./hooks";
import { useDisplayMoney } from "./useDisplayMoney";

/** Solo se abren enlaces http(s): la URL viene de una tienda externa y nunca debe poder ser `javascript:` u otro esquema. */
function safeHttpUrl(raw: string): string | null {
  try {
    const url = new URL(raw);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

function diffLabel(diffPct: number): { text: string; cheaper: boolean } {
  const pct = Math.round(Math.abs(diffPct) * 100);
  if (pct === 0) return { text: "Mismo precio", cheaper: false };
  return diffPct < 0 ? { text: `${pct} % más barata`, cheaper: true } : { text: `${pct} % más cara`, cheaper: false };
}

/** Alternativas de otras tiendas para un deseo. La hoja en sí (foco, Esc, fondo) la resuelve `Sheet`. */
export function OffersSheet({
  item,
  baseCurrency,
  onClose,
}: {
  item: WishlistItemView;
  baseCurrency: string;
  onClose: () => void;
}) {
  const offers = useOffers(item.id);
  const money = useDisplayMoney(baseCurrency);

  const data = offers.data;
  const total = data ? data.exact.length + data.similar.length : 0;
  // Mientras el servidor busque se espera; si se agotaron los intentos sin resultados, se corta y se ofrece reintentar.
  const searching = data?.refreshing === true && total === 0 && !offers.gaveUp;
  const store = item.product.storeName ?? hostnameOf(item.product.url);
  const title = item.manual?.title || item.product.title || "este producto";
  const actions: OfferActionsContext = { itemId: item.id, currentTitle: title, goalTarget: item.goal?.targetAmount ?? null, onReplaced: onClose };
  const country = data?.country ?? "";
  const hasImports = data ? [...data.exact, ...data.similar].some((o) => isImportStore(o.storeName, country)) : false;

  return (
    <Sheet title="Alternativas más baratas" subtitle={`Para: ${title}`} onClose={onClose}>
      {item.priceInBaseCurrency ? (
        <p className="-mt-2 text-sm font-semibold">Tu deseo hoy: {money.format(item.priceInBaseCurrency)}</p>
      ) : null}

      {offers.isPending || searching ? (
        <p role="status" className="rounded-button border-pop border-dashed border-outline bg-track p-3 text-sm font-semibold">
          Buscando ofertas en otras tiendas… puede tardar unos segundos.
        </p>
      ) : offers.isError ? (
        <div role="alert" className="flex flex-col items-start gap-2">
          <p className="text-sm font-semibold">No pudimos cargar las alternativas.</p>
          <Button variant="plain" onClick={() => void offers.refetch()}>
            Reintentar
          </Button>
        </div>
      ) : !data || total === 0 ? (
        <NoAlternatives summary={data?.summary ?? null} store={store} onRetry={() => void offers.searchAgain()} />
      ) : (
        <>
          <OfferGroup heading="Mismo producto" offers={data.exact} country={country} baseCurrency={baseCurrency} actions={actions} />
          <OfferGroup
            heading="Parecidos"
            note="Pueden diferir en modelo o características: revisá los detalles antes de comprar."
            offers={data.similar}
            country={country}
            baseCurrency={baseCurrency}
            actions={actions}
          />
          {hasImports ? (
            <p className="text-xs text-muted">
              «Importación»: la tienda lo trae del exterior. Puede sumar envío internacional e impuestos, y tardar más en llegar.
            </p>
          ) : null}
          <p className="text-xs text-muted">
            Precios de {data.country}
            {data.computedAt
              ? `, actualizados el ${new Date(data.computedAt).toLocaleString("es-AR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`
              : ""}
            . Pueden no incluir envío ni impuestos, y cambian sin aviso.
          </p>
        </>
      )}
    </Sheet>
  );
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/**
 * Sin alternativas. Si la búsqueda devolvió publicaciones pero ninguna sirvió, se dice cuántas y por qué
 * (más honesto que "no encontramos": el sistema sí buscó). Si no devolvió nada, se explica el motivo probable.
 */
function NoAlternatives({
  summary,
  store,
  onRetry,
}: {
  summary: OffersSummary | null;
  store: string;
  onRetry: () => void;
}) {
  const found = summary !== null && summary.received > 0;
  const reasons = summary
    ? [
        summary.sameStore > 0 ? `${plural(summary.sameStore, "es de", "son de")} ${store}, la misma tienda que tu producto` : null,
        summary.outOfRange > 0
          ? `${plural(summary.outOfRange, "tiene", "tienen")} un precio muy distinto (más de 40 % de diferencia)`
          : null,
        summary.otherProduct > 0 ? `${plural(summary.otherProduct, "es", "son")} de otro modelo o de otro tipo de producto` : null,
        summary.noPrice > 0 ? `${plural(summary.noPrice, "no tiene", "no tienen")} un precio que se pueda comparar` : null,
      ].filter((r): r is string => r !== null)
    : [];

  return (
    <div className="flex flex-col items-start gap-3">
      {found && summary ? (
        <>
          <p className="font-semibold">
            Encontramos {plural(summary.received, "publicación", "publicaciones")}, pero ninguna sirve como alternativa.
          </p>
          <ul className="flex list-disc flex-col gap-1 pl-5 text-sm text-muted">
            {reasons.map((reason) => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <p className="font-semibold">No encontramos alternativas para este producto.</p>
          <p className="text-sm text-muted">
            Puede que no haya otras tiendas que lo vendan en tu país, o que solo esté publicado en {store}.
          </p>
        </>
      )}
      <p className="text-xs text-muted">
        Guardamos el resultado unos días para no repetir la búsqueda: si ya buscamos hace poco, volver a intentar puede
        mostrar lo mismo.
      </p>
      <Button onClick={onRetry}>Volver a buscar</Button>
    </div>
  );
}

function OfferGroup({
  heading,
  note,
  offers,
  country,
  baseCurrency,
  actions,
}: {
  heading: string;
  note?: string;
  offers: RelatedOfferView[];
  country: string;
  baseCurrency: string;
  actions: OfferActionsContext;
}) {
  if (offers.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-display text-base font-extrabold">{heading}</h3>
      {note ? <p className="text-xs text-muted">{note}</p> : null}
      <ul className="flex flex-col gap-3">
        {offers.map((offer) => (
          <OfferRow key={`${offer.storeName}-${offer.url}`} offer={offer} imported={isImportStore(offer.storeName, country)} baseCurrency={baseCurrency} actions={actions} />
        ))}
      </ul>
    </section>
  );
}

function OfferRow({
  offer,
  imported,
  baseCurrency,
  actions,
}: {
  offer: RelatedOfferView;
  imported: boolean;
  baseCurrency: string;
  actions: OfferActionsContext;
}) {
  const money = useDisplayMoney(baseCurrency);
  const href = safeHttpUrl(offer.url);
  const diff = diffLabel(offer.diffPct);
  const inBase = offer.priceInBaseCurrency;
  const sameCurrency = offer.currency === baseCurrency;

  return (
    <li className="flex flex-col gap-3 rounded-card border-pop border-outline bg-surface p-3 shadow-pop-sm">
      <div className="flex gap-3">
      <ProductImage src={offer.imageUrl} className="h-20 w-20 rounded-chip" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate text-xs font-bold text-muted">{offer.storeName}</span>
        <h4 className="line-clamp-2 text-sm font-bold leading-tight">{offer.title}</h4>
        <p className="font-display text-lg font-extrabold leading-none">
          {inBase ? money.format(inBase) : formatMoney(offer.price, offer.currency)}
        </p>
        {inBase && !sameCurrency ? <p className="text-xs text-muted">En la tienda: {formatMoney(offer.price, offer.currency)}</p> : null}
        <div className="flex flex-wrap gap-1.5">
        <span
          className={`rounded-chip border-pop border-outline px-2 py-0.5 text-xs font-bold ${
            diff.cheaper ? "bg-semaphore-green text-on-pink" : "bg-track text-ink"
          }`}
        >
          {diff.text}
        </span>
        {imported ? (
          <span className="rounded-chip border-pop border-dashed border-outline px-2 py-0.5 text-xs font-bold text-ink">Importación</span>
        ) : null}
        </div>
      </div>
      </div>
      {/* Los botones van debajo, a todo el ancho de la tarjeta: en la columna angosta de al lado de la foto no entraban */}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center [&>*]:w-full sm:[&>*]:w-auto">
        <OfferActions url={offer.url} actions={actions} offer={offer} baseCurrency={baseCurrency} />
        {href ? (
          <LinkButton href={href} target="_blank" rel="noreferrer noopener" className="text-sm">
            {isGoogleShoppingUrl(offer.url) ? "Ver en Google Shopping" : "Ver en la tienda"}
          </LinkButton>
        ) : null}
      </div>
    </li>
  );
}

type OfferActionsContext = {
  /** El deseo desde el que se están mirando las alternativas. */
  itemId: string;
  currentTitle: string;
  /** Objetivo actual de la meta del deseo (en la moneda del usuario); null si no tiene meta. */
  goalTarget: string | null;
  /** Se llama cuando el deseo actual fue reemplazado (ya no existe): cierra la hoja. */
  onReplaced: () => void;
};

/**
 * Quedarse con una oferta SIN volver a leer la tienda (la oferta ya trae título, precio, tienda e imagen):
 *  - "Agregar a mi lista": la suma como un deseo nuevo.
 *  - "Reemplazar el actual": la suma y quita el deseo actual, que le pasa su meta de ahorro y sus aportes
 *    (pide confirmación porque el deseo viejo se borra).
 * El servidor toma los datos de la oferta guardada; acá solo se le dice cuál (su URL).
 * Si la URL ya está en la lista (se compara normalizada, igual que hace la API) se muestra como agregada.
 */
function OfferActions({
  url,
  actions,
  offer,
  baseCurrency,
}: {
  url: string;
  actions: OfferActionsContext;
  offer: RelatedOfferView;
  baseCurrency: string;
}) {
  const adopt = useAdoptOffer(actions.itemId);
  const items = useWishlistItems();
  const money = useDisplayMoney(baseCurrency);
  const [confirming, setConfirming] = useState(false);
  const [adjust, setAdjust] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Misma identidad que usa la API: para Google Shopping es el catalogid, no el texto de la búsqueda
  const identityOf = (raw: string): string | null => {
    try {
      return productIdentity(raw);
    } catch {
      return null;
    }
  };
  const offerIdentity = identityOf(url);
  const inList = offerIdentity !== null && (items.data?.items.some((i) => identityOf(i.product.url) === offerIdentity) ?? false);

  // Si el precio nuevo se aleja más de un 10 % del objetivo de la meta, se ofrece ajustarlo (viene tildado)
  const goalNow = actions.goalTarget === null ? null : Number(actions.goalTarget);
  const offerNow = offer.priceInBaseCurrency === null ? null : Number(offer.priceInBaseCurrency);
  const suggestGoalChange =
    goalNow !== null && offerNow !== null && goalNow > 0 && Math.abs(offerNow - goalNow) / goalNow > 0.1;

  if (safeHttpUrl(url) === null) return null; // sin enlace seguro no se ofrece guardarla
  if (inList || adopt.isSuccess) {
    return <span className="text-sm font-bold">Ya está en tu lista ✓</span>;
  }

  function run(mode: "add" | "replace") {
    setError(null);
    adopt.mutate(
      { url, mode, ...(mode === "replace" && suggestGoalChange ? { adjustGoalTarget: adjust } : {}) },
      {
        onSuccess: () => {
          if (mode === "replace") actions.onReplaced();
        },
        onError: (e) => {
          setConfirming(false);
          setError(e instanceof ApiError ? e.message : "No se pudo guardar la oferta.");
        },
      },
    );
  }

  return (
    <>
      {confirming ? (
        <div className="flex basis-full flex-col gap-2 rounded-button border-pop border-outline bg-track p-3">
          <p className="text-sm font-semibold">
            Vas a cambiar «{actions.currentTitle}» por esta oferta. Tu meta de ahorro y sus aportes pasan al deseo nuevo.
          </p>
          {suggestGoalChange && goalNow !== null && offerNow !== null ? (
            <Checkbox checked={adjust} onChange={(e) => setAdjust(e.target.checked)}>
              Ajustar el objetivo de la meta de {money.format(String(goalNow))} a {money.format(String(offerNow))}, el
              precio de esta oferta.
            </Checkbox>
          ) : null}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button className="text-sm sm:flex-1" disabled={adopt.isPending} onClick={() => run("replace")}>
              {adopt.isPending ? "Reemplazando…" : "Sí, reemplazar"}
            </Button>
            <Button variant="plain" className="text-sm sm:flex-1" disabled={adopt.isPending} onClick={() => setConfirming(false)}>
              Cancelar
            </Button>
          </div>
        </div>
      ) : (
        <>
          <Button className="text-sm" disabled={adopt.isPending} onClick={() => run("add")}>
            {adopt.isPending ? "Agregando…" : "Agregar a mi lista"}
          </Button>
          <Button variant="plain" className="text-sm" disabled={adopt.isPending} onClick={() => setConfirming(true)}>
            Reemplazar el actual
          </Button>
        </>
      )}
      {error ? (
        <p role="alert" className="basis-full text-sm font-semibold text-ink">
          {error}
        </p>
      ) : null}
    </>
  );
}

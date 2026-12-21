import type { OffersSummary, RelatedOfferView, WishlistItemView } from "@finwish/shared-types";
import { LinkButton, Button } from "../../components/ui";
import { ProductImage } from "../../components/ProductImage";
import { Sheet } from "../../components/Sheet";
import { formatMoney, hostnameOf } from "../../lib/format";
import { useOffers } from "./hooks";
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
          <OfferGroup heading="Mismo producto" offers={data.exact} baseCurrency={baseCurrency} />
          <OfferGroup
            heading="Parecidos"
            note="Pueden diferir en modelo o características: revisá los detalles antes de comprar."
            offers={data.similar}
            baseCurrency={baseCurrency}
          />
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
  baseCurrency,
}: {
  heading: string;
  note?: string;
  offers: RelatedOfferView[];
  baseCurrency: string;
}) {
  if (offers.length === 0) return null;
  return (
    <section className="flex flex-col gap-2">
      <h3 className="font-display text-base font-extrabold">{heading}</h3>
      {note ? <p className="text-xs text-muted">{note}</p> : null}
      <ul className="flex flex-col gap-3">
        {offers.map((offer) => (
          <OfferRow key={`${offer.storeName}-${offer.url}`} offer={offer} baseCurrency={baseCurrency} />
        ))}
      </ul>
    </section>
  );
}

function OfferRow({ offer, baseCurrency }: { offer: RelatedOfferView; baseCurrency: string }) {
  const money = useDisplayMoney(baseCurrency);
  const href = safeHttpUrl(offer.url);
  const diff = diffLabel(offer.diffPct);
  const inBase = offer.priceInBaseCurrency;
  const sameCurrency = offer.currency === baseCurrency;

  return (
    <li className="flex gap-3 rounded-card border-pop border-outline bg-surface p-3 shadow-pop-sm">
      <ProductImage src={offer.imageUrl} className="h-20 w-20 rounded-chip" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className="truncate text-xs font-bold text-muted">{offer.storeName}</span>
        <h4 className="line-clamp-2 text-sm font-bold leading-tight">{offer.title}</h4>
        <p className="font-display text-lg font-extrabold leading-none">
          {inBase ? money.format(inBase) : formatMoney(offer.price, offer.currency)}
        </p>
        {inBase && !sameCurrency ? <p className="text-xs text-muted">En la tienda: {formatMoney(offer.price, offer.currency)}</p> : null}
        <span
          className={`self-start rounded-chip border-pop border-outline px-2 py-0.5 text-xs font-bold ${
            diff.cheaper ? "bg-semaphore-green text-on-pink" : "bg-track text-ink"
          }`}
        >
          {diff.text}
        </span>
        {href ? (
          <LinkButton href={href} target="_blank" rel="noreferrer noopener" className="mt-1 self-start text-sm">
            Ver en la tienda
          </LinkButton>
        ) : null}
      </div>
    </li>
  );
}

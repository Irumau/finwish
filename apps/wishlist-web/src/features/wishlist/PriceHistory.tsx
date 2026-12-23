import { Link } from "react-router-dom";
import { MIN_PRICE_DROP, priceDropPercent, type PriceHistoryResponse, type WishlistItemView } from "@finwish/shared-types";
import { ChevronRightIcon } from "../../components/icons";
import { Button } from "../../components/ui";
import { formatMoney } from "../../lib/format";
import { useAuth } from "../../store/auth";
import { usePriceHistory } from "./hooks";
import { PriceChart, type ChartPoint } from "./PriceChart";

/** Un punto por día (el último del día), más el precio de hoy: los productos de ofertas solo guardan los cambios. */
function toDailyPoints(data: PriceHistoryResponse, item: WishlistItemView): ChartPoint[] {
  const points = data.points.map((p) => ({ price: Number(p.price), at: new Date(p.recordedAt).getTime() }));
  const { currentPrice, lastScrapedAt } = item.product;
  if (currentPrice && lastScrapedAt) {
    const now = { price: Number(currentPrice), at: new Date(lastScrapedAt).getTime() };
    if (now.at > (points[points.length - 1]?.at ?? 0)) points.push(now);
  }
  const byDay = new Map<string, ChartPoint>();
  for (const p of points) byDay.set(new Date(p.at).toDateString(), p);
  return [...byDay.values()];
}

/** Solo los días en que el precio cambió, del más nuevo al más viejo. */
const onlyChanges = (points: ChartPoint[]) => points.filter((p, i) => p.price !== points[i - 1]?.price).reverse();

/** Contenido de la hoja "Historial de precio". Todo va en la moneda de la tienda: es donde de verdad sube o baja. */
export function PriceHistory({
  item,
  baseCurrency,
  onEditTarget,
}: {
  item: WishlistItemView;
  baseCurrency: string;
  onEditTarget: () => void;
}) {
  const history = usePriceHistory(item.id);

  if (history.isPending) {
    return (
      <p role="status" className="text-sm font-semibold text-muted">
        Cargando el historial…
      </p>
    );
  }
  if (history.isError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-2">
        <p className="text-sm font-semibold">No pudimos cargar el historial.</p>
        <Button variant="plain" onClick={() => void history.refetch()}>
          Reintentar
        </Button>
      </div>
    );
  }

  const { currency } = history.data;
  const points = toDailyPoints(history.data, item);
  const today = points[points.length - 1];
  if (!currency || !today) return <p className="text-sm font-semibold">Todavía no hay precios registrados.</p>;

  const saved = history.data.savedPrice === null ? null : Number(history.data.savedPrice);
  const drop = priceDropPercent(saved, today.price);
  const lowest = Math.min(...points.map((p) => p.price));
  const changes = onlyChanges(points);
  const money = (value: number) => formatMoney(String(value), currency);

  return (
    <div className="flex flex-col gap-4">
      <div>
        <p className="text-xs font-semibold text-muted">Precio de hoy{currency === baseCurrency ? "" : ` en la tienda (${currency})`}</p>
        <p className="break-words font-display text-[28px] font-extrabold leading-tight">{money(today.price)}</p>
        {drop !== null ? <p className="text-sm font-semibold">Bajó {drop} % desde que lo guardaste.</p> : null}
      </div>

      {points.length > 1 ? (
        <PriceChart points={points} savedPrice={saved} currency={currency} />
      ) : (
        <p className="rounded-button border-pop border-dashed border-outline bg-track p-3 text-sm font-semibold">
          Recién empezamos a seguir este precio. El gráfico aparece cuando tengamos lecturas de más de un día.
        </p>
      )}

      <dl className="grid grid-cols-2 gap-3">
        {saved !== null ? (
          <div className="min-w-0">
            <dt className="flex items-center gap-1.5 text-xs font-semibold text-muted">
              {points.length > 1 ? <span aria-hidden="true" className="w-4 shrink-0 border-t-2 border-dashed border-muted" /> : null}
              Al guardarlo
            </dt>
            <dd className="break-words font-bold">{money(saved)}</dd>
          </div>
        ) : null}
        <div className="min-w-0">
          <dt className="text-xs font-semibold text-muted">El más bajo</dt>
          <dd className="break-words font-bold">{money(lowest)}</dd>
        </div>
      </dl>

      {changes.length > 1 ? (
        <details className="group rounded-button border-pop border-outline bg-surface px-3">
          <summary className="flex min-h-touch cursor-pointer items-center justify-between gap-2 text-sm font-bold text-brand-link">
            Ver cada cambio de precio
            <span aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-90">
              <ChevronRightIcon size={18} />
            </span>
          </summary>
          <table className="mb-3 w-full text-sm">
            <thead className="sr-only">
              <tr>
                <th scope="col">Día</th>
                <th scope="col">Precio</th>
              </tr>
            </thead>
            <tbody>
              {changes.map((p) => (
                <tr key={p.at} className="border-t-2 border-track">
                  <td className="py-1.5 text-muted">
                    {new Date(p.at).toLocaleDateString("es-AR", { day: "numeric", month: "short", year: "numeric" })}
                  </td>
                  <td className="py-1.5 text-right font-bold tabular-nums">{money(p.price)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      ) : null}

      {item.status === "SAVING" ? <AlertNote item={item} baseCurrency={baseCurrency} onEditTarget={onEditTarget} /> : null}
    </div>
  );
}

/** Cuándo avisamos por correo, y el acceso para elegir el precio que se quiere pagar. */
function AlertNote({ item, baseCurrency, onEditTarget }: { item: WishlistItemView; baseCurrency: string; onEditTarget: () => void }) {
  const enabled = useAuth((s) => s.user?.priceAlertsEmail ?? false);
  if (!enabled) {
    return (
      <p className="text-sm text-muted">
        Tenés apagados los avisos de baja de precio.{" "}
        <Link to="/perfil" className="font-bold text-brand-link underline">
          Activarlos en tu perfil
        </Link>
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted">
        Te avisamos por correo si baja un {Math.round(MIN_PRICE_DROP * 100)} % o más desde que lo guardaste
        {item.desiredPrice ? `, o si llega a ${formatMoney(item.desiredPrice, baseCurrency)}, el precio que querés pagar.` : ". También podés elegir a qué precio querés que te avisemos."}
      </p>
      <Button variant="plain" className="w-full" onClick={onEditTarget}>
        {item.desiredPrice ? "Cambiar mi precio" : "Elegir mi precio"}
      </Button>
    </div>
  );
}

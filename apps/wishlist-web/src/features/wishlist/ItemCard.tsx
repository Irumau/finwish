import { useState } from "react";
import type { WishlistItemView } from "@finwish/shared-types";
import { ApiError } from "@finwish/api-client";
import { Button } from "../../components/ui";
import { TrafficLightSticker } from "../../components/TrafficLightSticker";
import { formatMoney, hostnameOf } from "../../lib/format";
import { ManualPriceForm } from "./ManualPriceForm";
import { useClearManualData, useRemoveItem, useRetryScrape } from "./hooks";

export function ItemCard({ item, baseCurrency }: { item: WishlistItemView; baseCurrency: string }) {
  const [editing, setEditing] = useState(false);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  const clearManual = useClearManualData();
  const remove = useRemoveItem();
  const retry = useRetryScrape();

  const { product } = item;
  const isManual = item.priceSource === "MANUAL";
  const pending = product.scrapeStatus === "PENDING";
  const needsPrice = item.needsManualInput && item.priceSource === null;

  const retryButton = (
    <Button variant="plain" disabled={retry.isPending} onClick={() => retry.mutate(item.id)}>
      {retry.isPending ? "Reintentando…" : "Reintentar lectura"}
    </Button>
  );

  // Si el usuario cargó un título propio, manda sobre el que leyó el scraper.
  const title = (isManual && item.manual?.title) || product.title || hostnameOf(product.url);

  // Porcentaje solo para dibujar la barra; los importes se muestran tal cual llegan del API.
  const goal = item.goal;
  const percent = goal
    ? Math.min(100, Math.round((Number(goal.saved) / Number(goal.targetAmount)) * 100))
    : null;

  return (
    <li className="rounded-card border-pop border-outline bg-surface p-4 shadow-pop">
      <div className="flex gap-4">
        <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-button border-pop border-outline bg-track">
          {product.imageUrl ? (
            <img src={product.imageUrl} alt="" className="h-full w-full object-cover" loading="lazy" />
          ) : (
            <img src="/brand/finwish-isotipo.svg" alt="" aria-hidden="true" className="h-10 w-10 opacity-60" />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="line-clamp-2 font-display text-lg font-extrabold leading-tight text-ink">{title}</h3>
          <a
            href={product.url}
            target="_blank"
            rel="noreferrer noopener"
            className="text-sm font-semibold text-brand-link underline"
          >
            {product.storeName ?? hostnameOf(product.url)}
          </a>

          <div className="mt-2">
            {item.priceInBaseCurrency ? (
              <>
                <p className="font-display text-2xl font-extrabold text-ink">
                  {formatMoney(item.priceInBaseCurrency, baseCurrency)}
                </p>
                <p className="text-sm text-muted">
                  {isManual
                    ? "Precio cargado por vos"
                    : product.currency && product.currency !== baseCurrency && product.currentPrice
                      ? `Precio en la tienda: ${formatMoney(product.currentPrice, product.currency)}`
                      : "Precio de la tienda"}
                </p>
              </>
            ) : pending ? (
              <p className="font-semibold text-muted" role="status">
                Leyendo el producto…
              </p>
            ) : (
              <p className="font-semibold text-ink">No pudimos leer el precio.</p>
            )}
          </div>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        {item.trafficLight ? <TrafficLightSticker light={item.trafficLight} /> : null}
        {!item.trafficLight && item.priceInBaseCurrency && !goal ? (
          <p className="text-sm text-muted">Vinculá una meta de ahorro para ver el semáforo.</p>
        ) : null}
      </div>

      {goal && percent !== null ? (
        <div className="mt-4">
          <div className="flex justify-between text-sm font-semibold text-ink">
            <span>{goal.name}</span>
            <span>
              {formatMoney(goal.saved, baseCurrency)} de {formatMoney(goal.targetAmount, baseCurrency)}
            </span>
          </div>
          <div
            role="progressbar"
            aria-label={`Ahorro de ${goal.name}`}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            className="mt-1.5 h-3.5 overflow-hidden rounded-full border-pop border-outline bg-track"
          >
            <div className="h-full bg-brand-pink" style={{ width: `${percent}%` }} />
          </div>
        </div>
      ) : null}

      {needsPrice && !editing ? (
        <div className="mt-4 rounded-button border-pop border-dashed border-outline bg-track p-3">
          <p className="font-semibold text-ink">Esta tienda no nos deja leer el precio.</p>
          <div className="mt-2 flex flex-wrap gap-3">
            <Button onClick={() => setEditing(true)}>Cargar precio</Button>
            {retryButton}
          </div>
        </div>
      ) : null}

      {retry.error ? (
        <p role="alert" className="mt-3 font-semibold text-ink">
          {retry.error instanceof ApiError ? retry.error.message : "No se pudo reintentar la lectura."}
        </p>
      ) : null}

      {editing ? (
        <ManualPriceForm item={item} baseCurrency={baseCurrency} onDone={() => setEditing(false)} />
      ) : null}

      {!editing ? (
        <div className="mt-4 flex flex-wrap gap-3">
          {isManual ? (
            <>
              <Button variant="plain" onClick={() => setEditing(true)}>
                Editar precio
              </Button>
              <Button variant="plain" disabled={clearManual.isPending} onClick={() => clearManual.mutate(item.id)}>
                Quitar precio manual
              </Button>
              {item.needsManualInput && !pending ? retryButton : null}
            </>
          ) : null}
          {confirmingRemove ? (
            <>
              <Button variant="danger" disabled={remove.isPending} onClick={() => remove.mutate(item.id)}>
                Sí, quitar
              </Button>
              <Button variant="plain" onClick={() => setConfirmingRemove(false)}>
                Cancelar
              </Button>
            </>
          ) : (
            <Button variant="plain" onClick={() => setConfirmingRemove(true)}>
              Quitar de la wishlist
            </Button>
          )}
        </div>
      ) : null}
    </li>
  );
}

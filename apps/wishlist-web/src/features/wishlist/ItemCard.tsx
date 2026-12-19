import { useState } from "react";
import type { WishlistItemView } from "@finwish/shared-types";
import { ApiError } from "@finwish/api-client";
import { Button, LinkButton } from "../../components/ui";
import { ProductImage } from "../../components/ProductImage";
import { SegmentedProgress } from "../../components/SegmentedProgress";
import { TrafficLightSticker } from "../../components/TrafficLightSticker";
import { formatMoney, formatShortDate, hostnameOf } from "../../lib/format";
import { GoalSection, RemoveGoalButton } from "./GoalSection";
import { ManualPriceForm } from "./ManualPriceForm";
import { useClearManualData, useRemoveItem, useRetryScrape } from "./hooks";
import { useDisplayMoney } from "./useDisplayMoney";

/**
 * Tarjeta de un deseo. Dos tamaños, como en el diseño:
 *  - destacada: ancho completo, con foto grande, fecha de la meta y más detalle;
 *  - compacta: va de a dos por fila en el celular.
 */
export function ItemCard({
  item,
  baseCurrency,
  featured = false,
}: {
  item: WishlistItemView;
  baseCurrency: string;
  featured?: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
  // Los formularios de meta necesitan ancho: en el celular la tarjeta compacta ocupa la fila entera mientras se usan.
  const [goalOpen, setGoalOpen] = useState(false);
  const clearManual = useClearManualData();
  const remove = useRemoveItem();
  const retry = useRetryScrape();
  const money = useDisplayMoney(baseCurrency);

  const { product, goal } = item;
  const isManual = item.priceSource === "MANUAL";
  const pending = product.scrapeStatus === "PENDING";
  const needsPrice = item.needsManualInput && item.priceSource === null;
  const store = product.storeName ?? hostnameOf(product.url);
  // Si el usuario cargó un título propio, manda sobre el que leyó el scraper.
  const title = (isManual && item.manual?.title) || product.title || hostnameOf(product.url);

  // Porcentaje solo para dibujar la barra; los importes se muestran tal cual llegan del API.
  const percent = goal ? Math.min(100, Math.round((Number(goal.saved) / Number(goal.targetAmount)) * 100)) : null;

  const priceNote = isManual
    ? "Precio cargado por vos"
    : product.currency && product.currency !== baseCurrency && product.currentPrice
      ? `En la tienda: ${formatMoney(product.currentPrice, product.currency)}`
      : null;

  const retryButton = (
    <Button variant="plain" disabled={retry.isPending} onClick={() => retry.mutate(item.id)}>
      {retry.isPending ? "Reintentando…" : "Reintentar lectura"}
    </Button>
  );

  const priceBlock = item.priceInBaseCurrency ? (
    <div className="flex flex-col gap-0.5">
      <p className={`font-display font-extrabold leading-none text-ink ${featured ? "text-2xl" : "text-[19px]"}`}>
        {money.format(item.priceInBaseCurrency)}
      </p>
      {priceNote ? <p className="text-xs text-muted">{priceNote}</p> : null}
    </div>
  ) : pending ? (
    <p role="status" className="text-sm font-semibold text-muted">
      Leyendo el producto…
    </p>
  ) : (
    <p className="text-sm font-semibold text-ink">Sin precio todavía</p>
  );

  const goalBlock =
    goal && percent !== null ? (
      <div className="flex flex-col gap-1.5">
        <SegmentedProgress percent={percent} small={!featured} label={`Ahorro de ${goal.name}`} />
        <div className="flex justify-between gap-2 text-xs font-semibold text-muted">
          <span>
            {featured ? `${money.format(goal.saved)} ahorrados · ${percent}%` : `${percent}% ahorrado`}
          </span>
          {featured && goal.targetDate ? (
            <span className="shrink-0">Meta: {formatShortDate(goal.targetDate)}</span>
          ) : null}
        </div>
      </div>
    ) : null;

  const goalActions = !editing ? <GoalSection item={item} baseCurrency={baseCurrency} onOpenChange={setGoalOpen} /> : null;

  const notice =
    needsPrice && !editing ? (
      <div className="rounded-button border-pop border-dashed border-outline bg-track p-3">
        <p className="text-sm font-semibold text-ink">No pudimos leer el precio automáticamente.</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button onClick={() => setEditing(true)}>Cargar precio</Button>
          {retryButton}
        </div>
      </div>
    ) : null;

  const retryError = retry.error ? (
    <p role="alert" className="text-sm font-semibold text-ink">
      {retry.error instanceof ApiError ? retry.error.message : "No se pudo reintentar la lectura."}
    </p>
  ) : null;

  const form = editing ? (
    <ManualPriceForm item={item} baseCurrency={baseCurrency} onDone={() => setEditing(false)} />
  ) : null;

  const options = !editing ? (
    <>
      <button
        type="button"
        aria-expanded={optionsOpen}
        onClick={() => setOptionsOpen((open) => !open)}
        className="inline-flex min-h-touch items-center self-start text-sm font-bold text-brand-link underline"
      >
        {optionsOpen ? "Ocultar opciones" : "Opciones"}
      </button>
      {optionsOpen ? (
        <div className="flex flex-wrap gap-2">
          <LinkButton href={product.url} target="_blank" rel="noreferrer noopener">
            Ver en la tienda
          </LinkButton>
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
          {goal ? <RemoveGoalButton goalId={goal.id} /> : null}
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
    </>
  ) : null;

  const chip = item.trafficLight ? <TrafficLightSticker light={item.trafficLight} /> : null;

  if (featured) {
    return (
      <li className="col-span-2 flex flex-col gap-3 rounded-card border-pop border-outline bg-surface p-3.5 shadow-pop">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-xs font-bold text-muted">{store}</span>
          {chip}
        </div>
        <div className="flex items-center gap-3">
          <ProductImage src={product.imageUrl} className="h-20 w-20 rounded-button" />
          <div className="flex min-w-0 flex-1 flex-col gap-1.5">
            <h3 className="line-clamp-2 text-[15px] font-bold leading-tight text-ink">{title}</h3>
            {priceBlock}
          </div>
        </div>
        {goalBlock}
        {goalActions}
        {notice}
        {retryError}
        {form}
        {options}
      </li>
    );
  }

  return (
    <li
      className={`flex flex-col gap-1.5 rounded-card border-pop border-outline bg-surface p-2.5 shadow-pop ${
        editing || goalOpen ? "col-span-2 md:col-span-1" : ""
      }`}
    >
      <ProductImage src={product.imageUrl} className="h-28 w-full rounded-chip" />
      <span className="truncate text-xs font-bold text-muted">{store}</span>
      <h3 className="line-clamp-2 text-sm font-bold leading-tight text-ink">{title}</h3>
      {priceBlock}
      {goalBlock}
      {goalActions}
      {chip ? <div className="self-start">{chip}</div> : null}
      {notice}
      {retryError}
      {form}
      {options}
    </li>
  );
}

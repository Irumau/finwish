import { useState, type ReactNode } from "react";
import { isGoogleShoppingUrl, type WishlistItemView } from "@finwish/shared-types";
import { ApiError } from "@finwish/api-client";
import { Button, LinkButton } from "../../components/ui";
import { ProductImage } from "../../components/ProductImage";
import { SegmentedProgress } from "../../components/SegmentedProgress";
import { Sheet } from "../../components/Sheet";
import { TrafficLightSticker } from "../../components/TrafficLightSticker";
import { formatMoney, hostnameOf } from "../../lib/format";
import { EditItemForm } from "./EditItemForm";
import { ContributionForm, ContributionList, GoalForm, RemoveGoalButton } from "./GoalSection";
import { ManualPriceForm } from "./ManualPriceForm";
import { OffersSheet } from "./OffersSheet";
import { useClearManualData, useRemoveItem, useRetryScrape } from "./hooks";
import { useDisplayMoney } from "./useDisplayMoney";

/** Qué hoja está abierta. Todo lo que no cabe en la tarjeta se hace en una hoja, para que todas las tarjetas midan lo mismo. */
type SheetName = "offers" | "options" | "goal-create" | "contribute" | "history" | "edit" | "manual";

/**
 * Tarjeta de un deseo. Todas tienen el mismo tamaño y la misma estructura:
 *   foto · tienda · título · precio · ahorro/semáforo · [acción principal] · [Ofertas | Opciones]
 * Los botones van siempre abajo (mt-auto), alineados entre tarjetas de una misma fila.
 */
export function ItemCard({ item, baseCurrency }: { item: WishlistItemView; baseCurrency: string }) {
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const [confirmingRemove, setConfirmingRemove] = useState(false);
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
  const close = () => {
    setSheet(null);
    setConfirmingRemove(false);
  };

  // Porcentaje solo para dibujar la barra; los importes se muestran tal cual llegan del API.
  const percent = goal ? Math.min(100, Math.round((Number(goal.saved) / Number(goal.targetAmount)) * 100)) : null;

  // Guardado desde una oferta: el enlace es la ficha de Google Shopping y el precio es el que se vio ese día
  const fromOffer = isGoogleShoppingUrl(product.url);
  const offerDay = product.lastScrapedAt
    ? new Date(product.lastScrapedAt).toLocaleDateString("es-AR", { day: "numeric", month: "short" })
    : null;

  const priceNote = isManual
    ? "Precio cargado por vos"
    : fromOffer
      ? `Precio de la oferta${offerDay ? ` del ${offerDay}` : ""}`
      : product.currency && product.currency !== baseCurrency && product.currentPrice
      ? `En la tienda: ${formatMoney(product.currentPrice, product.currency)}`
      : null;

  // ---- Botones: una acción principal (arriba) y una fila de dos (abajo) ----
  const canOffers = product.scrapeStatus === "COMPLETED" && item.priceInBaseCurrency !== null;
  const primary = needsPrice
    ? { label: "Cargar precio", open: "manual" as const }
    : !goal && item.priceInBaseCurrency
      ? { label: "Crear meta", open: "goal-create" as const }
      : goal && goal.status === "ACTIVE" && !goal.reached
        ? { label: "Aportar", open: "contribute" as const }
        : null;

  const secondary = needsPrice ? (
    <Button
      variant="plain"
      className="w-full !px-2 text-sm"
      disabled={retry.isPending}
      onClick={() => retry.mutate(item.id)}
    >
      {retry.isPending ? "Leyendo…" : "Reintentar"}
    </Button>
  ) : canOffers ? (
    <Button variant="plain" className="w-full !px-2 text-sm" onClick={() => setSheet("offers")}>
      Ofertas
    </Button>
  ) : null;

  const retryError = retry.error ? (
    <p role="alert" className="text-xs font-semibold text-ink">
      {retry.error instanceof ApiError ? retry.error.message : "No se pudo reintentar la lectura."}
    </p>
  ) : null;

  // ---- Contenido de la hoja abierta ----
  const sheets: Record<Exclude<SheetName, "offers">, { title: string; body: ReactNode }> = {
    options: {
      title: "Opciones",
      body: (
        <div className="flex flex-col gap-2">
          <LinkButton href={product.url} target="_blank" rel="noreferrer noopener" className="w-full">
            {fromOffer ? "Ver en Google Shopping" : "Ver en la tienda"}
          </LinkButton>
          <Button variant="plain" className="w-full" onClick={() => setSheet("edit")}>
            Editar deseo
          </Button>
          {goal ? (
            <Button variant="plain" className="w-full" onClick={() => setSheet("history")}>
              Ver aportes
            </Button>
          ) : null}
          {isManual ? (
            <>
              <Button variant="plain" className="w-full" onClick={() => setSheet("manual")}>
                Editar precio
              </Button>
              <Button
                variant="plain"
                className="w-full"
                disabled={clearManual.isPending}
                onClick={() => clearManual.mutate(item.id, { onSuccess: close })}
              >
                Quitar precio manual
              </Button>
              {item.needsManualInput && !pending ? (
                <Button variant="plain" className="w-full" disabled={retry.isPending} onClick={() => retry.mutate(item.id)}>
                  {retry.isPending ? "Leyendo…" : "Reintentar lectura"}
                </Button>
              ) : null}
            </>
          ) : null}
          {goal ? <RemoveGoalButton goalId={goal.id} /> : null}
          {confirmingRemove ? (
            <>
              <Button variant="danger" className="w-full" disabled={remove.isPending} onClick={() => remove.mutate(item.id)}>
                Sí, quitar de la wishlist
              </Button>
              <Button variant="plain" className="w-full" onClick={() => setConfirmingRemove(false)}>
                Cancelar
              </Button>
            </>
          ) : (
            <Button variant="plain" className="w-full" onClick={() => setConfirmingRemove(true)}>
              Quitar de la wishlist
            </Button>
          )}
          {retryError}
        </div>
      ),
    },
    "goal-create": {
      title: "Crear meta de ahorro",
      body: <GoalForm item={item} baseCurrency={baseCurrency} onDone={close} />,
    },
    contribute: {
      title: "Aportar a tu meta",
      body: goal ? (
        <ContributionForm goalId={goal.id} remaining={goal.remaining} baseCurrency={baseCurrency} onDone={close} />
      ) : null,
    },
    history: {
      title: "Aportes de tu meta",
      body: goal ? <ContributionList goalId={goal.id} baseCurrency={baseCurrency} /> : null,
    },
    edit: { title: "Editar deseo", body: <EditItemForm item={item} baseCurrency={baseCurrency} onDone={close} /> },
    manual: { title: "Precio del producto", body: <ManualPriceForm item={item} baseCurrency={baseCurrency} onDone={close} /> },
  };

  return (
    <li className="flex h-full flex-col gap-2 rounded-card border-pop border-outline bg-surface p-2.5 shadow-pop">
      <ProductImage src={product.imageUrl} className="h-28 w-full rounded-chip" />
      <span className="truncate text-xs font-bold text-muted">{store}</span>
      <h3 className="line-clamp-2 min-h-[2.2rem] text-sm font-bold leading-tight text-ink">{title}</h3>

      {/* Precio: alto mínimo fijo para que la nota opcional no mueva el resto */}
      <div className="min-h-[2.6rem]">
        {item.priceInBaseCurrency ? (
          <>
            <p className="break-words font-display text-base font-extrabold leading-tight text-ink md:text-[19px]">
              {money.format(item.priceInBaseCurrency)}
            </p>
            {priceNote ? <p className="line-clamp-1 text-xs text-muted">{priceNote}</p> : null}
          </>
        ) : pending ? (
          <p role="status" className="text-sm font-semibold text-muted">
            Leyendo el producto…
          </p>
        ) : (
          <p className="text-sm font-semibold text-ink">Sin precio todavía</p>
        )}
      </div>

      {/* Ahorro: barra si hay meta; si no, un texto corto que explica por qué no hay semáforo */}
      <div className="flex min-h-[2.4rem] flex-col justify-center gap-1">
        {goal && percent !== null ? (
          <>
            <SegmentedProgress percent={percent} small label={`Ahorro de ${goal.name}`} />
            <p className="truncate text-xs font-semibold text-muted">
              {goal.reached ? "¡Meta alcanzada!" : `${percent}% ahorrado`}
            </p>
          </>
        ) : (
          <p className="text-xs text-muted">Sin meta de ahorro todavía</p>
        )}
      </div>

      <div className="min-h-[26px]">{item.trafficLight ? <TrafficLightSticker light={item.trafficLight} /> : null}</div>

      <div className="mt-auto flex flex-col gap-2 pt-1">
        {primary ? (
          <Button className="w-full text-sm" onClick={() => setSheet(primary.open)}>
            {primary.label}
          </Button>
        ) : null}
        <div className={`grid gap-2 ${secondary ? "grid-cols-2" : "grid-cols-1"}`}>
          {secondary}
          <Button variant="plain" className="w-full !px-2 text-sm" onClick={() => setSheet("options")}>
            Opciones
          </Button>
        </div>
        {!needsPrice ? retryError : null}
      </div>

      {sheet === "offers" ? <OffersSheet item={item} baseCurrency={baseCurrency} onClose={close} /> : null}
      {sheet && sheet !== "offers" ? (
        <Sheet title={sheets[sheet].title} subtitle={title} onClose={close}>
          {sheets[sheet].body}
        </Sheet>
      ) : null}
    </li>
  );
}

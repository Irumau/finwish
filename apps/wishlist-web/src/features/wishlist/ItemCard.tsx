import { useState, type ReactNode } from "react";
import { isGoogleShoppingUrl, priceDropPercent, type WishlistItemView } from "@finwish/shared-types";
import { ApiError } from "@finwish/api-client";
import { Button, LinkButton } from "../../components/ui";
import { ArrowDownIcon, ChartIcon, CheckIcon, CoinsIcon, ExternalIcon, PencilIcon, RefreshIcon, TagIcon, TrashIcon } from "../../components/icons";
import { MenuList, MenuRow } from "../../components/MenuList";
import { RemoveOption } from "../../components/RemoveOption";
import { ProductImage } from "../../components/ProductImage";
import { SegmentedProgress } from "../../components/SegmentedProgress";
import { Sheet } from "../../components/Sheet";
import { TrafficLightSticker } from "../../components/TrafficLightSticker";
import { formatMoney, hostnameOf } from "../../lib/format";
import { EditItemForm } from "./EditItemForm";
import { ContributionForm, ContributionList, GoalSheetBody } from "./GoalSection";
import { ManualPriceForm } from "./ManualPriceForm";
import { OffersSheet } from "./OffersSheet";
import { PriceHistory } from "./PriceHistory";
import { useClearManualData, useRemoveItem, useRetryScrape, useUpdateItem } from "./hooks";
import { useRemoveGoal } from "./goal-hooks";
import { useDisplayMoney } from "./useDisplayMoney";

/** Qué hoja está abierta. Todo lo que no cabe en la tarjeta se hace en una hoja, para que todas las tarjetas midan lo mismo. */
type SheetName = "offers" | "purchase" | "options" | "remove" | "goal-create" | "contribute" | "history" | "price-history" | "edit" | "manual";

/**
 * Tarjeta de un deseo. Todas tienen el mismo tamaño y la misma estructura:
 *   foto · tienda · título · precio · ahorro/semáforo · [acción principal] · [Ofertas | Opciones]
 * Los botones van siempre abajo (mt-auto), alineados entre tarjetas de una misma fila.
 */
export function ItemCard({ item, baseCurrency }: { item: WishlistItemView; baseCurrency: string }) {
  const [sheet, setSheet] = useState<SheetName | null>(null);
  const clearManual = useClearManualData();
  const remove = useRemoveItem();
  const removeGoal = useRemoveGoal();
  const retry = useRetryScrape();
  const update = useUpdateItem();
  const money = useDisplayMoney(baseCurrency);

  const { product, goal } = item;
  const purchased = item.status === "PURCHASED";
  const isManual = item.priceSource === "MANUAL";
  const pending = product.scrapeStatus === "PENDING";
  const needsPrice = item.needsManualInput && item.priceSource === null;
  const store = product.storeName ?? hostnameOf(product.url);
  // Si el usuario cargó un título propio, manda sobre el que leyó el scraper.
  const title = (isManual && item.manual?.title) || product.title || hostnameOf(product.url);
  const close = () => {
    setSheet(null);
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

  // Baja desde que se guardó, medida en la moneda de la tienda (el tipo de cambio no cuenta como oferta)
  const drop = purchased
    ? null
    : priceDropPercent(
        item.savedPrice === null ? null : Number(item.savedPrice),
        product.currentPrice === null ? null : Number(product.currentPrice),
      );

  // ---- Botones: una acción principal (arriba) y una fila de dos (abajo) ----
  const canOffers = !purchased && product.scrapeStatus === "COMPLETED" && item.priceInBaseCurrency !== null;
  const primary = purchased
    ? null
    : needsPrice
    ? { label: "Cargar precio", open: "manual" as const }
    : !goal && item.priceInBaseCurrency
      ? { label: "Crear meta", open: "goal-create" as const }
      : goal && goal.status === "ACTIVE" && !goal.reached
        ? { label: "Aportar", open: "contribute" as const }
        : goal?.reached
          ? { label: "Marcar comprado", open: "purchase" as const }
          : null;

  const secondary = purchased ? null : needsPrice ? (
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

  const errorText = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
  // Qué se puede quitar, para la pista de la fila ("el precio, la meta o el deseo")
  const removable = [isManual && !purchased ? "el precio" : null, goal && !purchased ? "la meta" : null, "el deseo"].filter(
    (part): part is string => part !== null,
  );
  const removeHint = `Quitar ${removable.length > 1 ? `${removable.slice(0, -1).join(", ")} o ${removable[removable.length - 1]}` : removable[0]}`;

  // ---- Contenido de la hoja abierta ----
  const sheets: Record<Exclude<SheetName, "offers">, { title: string; body: ReactNode }> = {
    purchase: {
      title: purchased ? "Volver a mis deseos" : "Marcar como comprado",
      body: (
        <div className="flex flex-col gap-3">
          <p className="text-sm font-semibold text-ink">
            {purchased
              ? "El producto vuelve a tu lista de deseos y deja de figurar como comprado."
              : "El producto pasa a «Comprados» y deja de buscarse su precio. Si tenés una meta, queda completada. Lo podés deshacer cuando quieras."}
          </p>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              className="sm:flex-1"
              disabled={update.isPending}
              onClick={() => update.mutate({ id: item.id, input: { status: purchased ? "SAVING" : "PURCHASED" } }, { onSuccess: close })}
            >
              {update.isPending ? "Guardando…" : purchased ? "Sí, volver" : "Sí, lo compré"}
            </Button>
            <Button variant="plain" className="sm:flex-1" disabled={update.isPending} onClick={close}>
              Cancelar
            </Button>
          </div>
          {update.isError ? (
            <p role="alert" className="text-sm font-semibold text-ink">
              {update.error instanceof ApiError ? update.error.message : "No se pudo guardar el cambio."}
            </p>
          ) : null}
        </div>
      ),
    },
    options: {
      title: "Opciones",
      body: (
        <div className="flex flex-col gap-4">
          <LinkButton href={product.url} target="_blank" rel="noreferrer noopener" className="w-full">
            {fromOffer ? "Ver en Google Shopping" : "Ver en la tienda"}
            <ExternalIcon size={18} />
          </LinkButton>

          <MenuList>
            {purchased ? null : (
              <MenuRow icon={<PencilIcon />} label="Editar deseo" hint="Prioridad, precio, fecha y notas" onClick={() => setSheet("edit")} />
            )}
            {item.priceSource === "SCRAPED" ? (
              <MenuRow
                icon={<ChartIcon />}
                label="Historial de precio"
                hint={drop !== null ? `Bajó ${drop} % desde que lo guardaste` : "Cómo cambió y cuándo te avisamos"}
                onClick={() => setSheet("price-history")}
              />
            ) : null}
            {goal ? (
              <MenuRow icon={<CoinsIcon />} label="Ver aportes" hint="Lo que ahorraste para este deseo" onClick={() => setSheet("history")} />
            ) : null}
            {isManual && !purchased ? (
              <MenuRow icon={<TagIcon />} label="Editar precio" hint="Lo cargaste a mano" onClick={() => setSheet("manual")} />
            ) : null}
            {isManual && !purchased && item.needsManualInput && !pending ? (
              <MenuRow
                icon={<RefreshIcon />}
                label={retry.isPending ? "Leyendo…" : "Reintentar lectura"}
                hint="Volver a leer el precio en la tienda"
                disabled={retry.isPending}
                onClick={() => retry.mutate(item.id)}
              />
            ) : null}
            <MenuRow
              icon={<CheckIcon />}
              label={purchased ? "Volver a mis deseos" : "Marcar como comprado"}
              hint={purchased ? "Deja de figurar como comprado" : "Pasa a la pestaña Comprados"}
              onClick={() => setSheet("purchase")}
            />
          </MenuList>

          <MenuList>
            <MenuRow tone="danger" icon={<TrashIcon />} label="Quitar" hint={removeHint} onClick={() => setSheet("remove")} />
          </MenuList>
          {retryError}
        </div>
      ),
    },
    remove: {
      title: "Quitar",
      body: (
        <div className="flex flex-col gap-3">
          {isManual && !purchased ? (
            <RemoveOption
              title="El precio que cargaste"
              hint="Se borra tu precio. El deseo queda sin precio hasta que lo cargues de nuevo o se lea en la tienda."
              action="Quitar precio"
              confirmLabel="Sí, quitar precio"
              pending={clearManual.isPending}
              error={clearManual.error ? errorText(clearManual.error, "No se pudo quitar el precio.") : null}
              onConfirm={() => clearManual.mutate(item.id, { onSuccess: close })}
            />
          ) : null}
          {goal && !purchased ? (
            <RemoveOption
              title="La meta de ahorro"
              hint="Se borran la meta y sus aportes. El deseo se conserva."
              action="Quitar meta"
              confirmLabel="Sí, quitar meta"
              pending={removeGoal.isPending}
              error={removeGoal.error ? errorText(removeGoal.error, "No se pudo quitar la meta.") : null}
              onConfirm={() => removeGoal.mutate(goal.id, { onSuccess: close })}
            />
          ) : null}
          <RemoveOption
            title="El deseo"
            hint={
              purchased
                ? "Se quita de tus comprados. No se puede deshacer."
                : goal
                  ? "Se quita de tu lista. Su meta de ahorro y sus aportes se conservan: la podés usar en otro deseo."
                  : "Se quita de tu lista. No se puede deshacer."
            }
            action="Quitar de la wishlist"
            confirmLabel="Sí, quitar"
            pending={remove.isPending}
            error={remove.error ? errorText(remove.error, "No se pudo quitar el deseo.") : null}
            onConfirm={() => remove.mutate(item.id)}
          />
        </div>
      ),
    },
    "goal-create": {
      title: "Crear meta de ahorro",
      body: <GoalSheetBody item={item} baseCurrency={baseCurrency} onDone={close} />,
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
    "price-history": {
      title: "Historial de precio",
      body: <PriceHistory item={item} baseCurrency={baseCurrency} onEditTarget={() => setSheet("edit")} />,
    },
    edit: { title: "Editar deseo", body: <EditItemForm item={item} baseCurrency={baseCurrency} onDone={close} /> },
    manual: { title: "Precio del producto", body: <ManualPriceForm item={item} baseCurrency={baseCurrency} onDone={close} /> },
  };

  return (
    <li className="flex h-full flex-col gap-2 rounded-card border-pop border-outline bg-surface p-2.5 shadow-pop">
      {/* Celular (una columna): foto a la izquierda y datos a la derecha. Desde `sm` (dos o más columnas): foto arriba. */}
      <div className="flex gap-3 sm:flex-col sm:gap-2">
        <ProductImage src={product.imageUrl} className="h-24 w-24 rounded-chip sm:h-28 sm:w-full" />
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <span className="truncate text-xs font-bold text-muted">{store}</span>
          <h3 className="line-clamp-2 min-h-[2.2rem] break-words text-sm font-bold leading-tight text-ink">{title}</h3>

          {/* Precio: alto mínimo fijo para que la nota opcional no mueva el resto */}
          <div className="min-h-[2.6rem]">
            {item.priceInBaseCurrency ? (
              <>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <p className="min-w-0 break-words font-display text-base font-extrabold leading-tight text-ink md:text-[19px]">
                    {money.format(item.priceInBaseCurrency)}
                  </p>
                  {drop !== null ? (
                    <span className="inline-flex items-center gap-0.5 whitespace-nowrap rounded-chip border-pop border-outline bg-semaphore-green px-1.5 text-xs font-bold text-on-pink">
                      <ArrowDownIcon size={12} />
                      <span className="sr-only">Bajó </span>
                      {drop} %<span className="sr-only"> desde que lo guardaste</span>
                    </span>
                  ) : null}
                </div>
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
        </div>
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

      <div className="min-h-[26px]">
        {purchased ? (
          <span className="inline-flex items-center gap-1 rounded-chip border-pop border-outline bg-semaphore-green px-2 py-0.5 text-xs font-bold text-on-pink">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" />
            </svg>
            Comprado
          </span>
        ) : item.trafficLight ? (
          <TrafficLightSticker light={item.trafficLight} />
        ) : null}
      </div>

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

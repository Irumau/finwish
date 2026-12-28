import { useState } from "react";
import type { WishlistItemView } from "@finwish/shared-types";
import { errorMessage } from "@finwish/api-client";
import { Button, EmptyState, LoadError, PageHeader, PlusIcon, SegmentedTabs } from "@finwish/ui";
import { AppShell, useAuth } from "@finwish/account";
import { AlertsBell } from "./AlertsSheet";
import { AddItemForm } from "./AddItemForm";
import { CurrencyViewer, RatesCredit } from "./CurrencyViewer";
import { ItemCard } from "./ItemCard";
import { useWishlistItems } from "./hooks";

type ListTab = "pending" | "purchased";

function summary(items: WishlistItemView[], purchasedCount: number): string {
  const total = `${items.length} ${items.length === 1 ? "pendiente" : "pendientes"}`;
  const buyable = items.filter((item) => item.trafficLight === "GREEN").length;
  const parts = [total];
  if (buyable > 0) parts.push(`${buyable} ${buyable === 1 ? "ya es comprable" : "ya son comprables"}`);
  if (purchasedCount > 0) parts.push(`${purchasedCount} ${purchasedCount === 1 ? "comprado" : "comprados"}`);
  return parts.join(" · ");
}

/** Grilla de tarjetas: 1 columna en celular, 2 desde `sm`, 3 desde `md`, 4 desde `lg`. Todas las tarjetas miden lo mismo. */
function ItemGrid({ items, baseCurrency }: { items: WishlistItemView[]; baseCurrency: string }) {
  return (
    <ul className="grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
      {items.map((item) => (
        <ItemCard key={item.id} item={item} baseCurrency={baseCurrency} />
      ))}
    </ul>
  );
}

export function WishlistPage() {
  const user = useAuth((s) => s.user);
  const { data, isPending, error, refetch } = useWishlistItems();
  const [tab, setTab] = useState<ListTab>("pending");

  // La ruta ya está protegida, pero TypeScript no lo sabe: el user es `User | null`.
  if (!user) return null;

  const all = data?.items ?? [];
  const pending = all.filter((item) => item.status !== "PURCHASED");
  const purchased = all.filter((item) => item.status === "PURCHASED");
  const shown = tab === "pending" ? pending : purchased;

  /** Lleva a la tarjeta de un deseo: el foco la enmarca y hace que el lector de pantalla la lea. */
  const showItem = (itemId: string) => {
    setTab("pending");
    // Después de dibujar: la hoja se tiene que cerrar primero, porque al hacerlo devuelve el foco a la campana
    setTimeout(() => {
      const card = document.getElementById(`deseo-${itemId}`);
      card?.focus({ preventScroll: true });
      card?.scrollIntoView({ block: "center" });
    }, 50);
  };

  return (
    <AppShell>
      <PageHeader
        wide
        aside={<AlertsBell onShowItem={showItem} />}
        title="Mis deseos"
        subtitle={isPending ? "Cargando…" : data ? summary(pending, purchased.length) : "No pudimos cargar la lista"}
      >
        <div className="max-w-2xl">
          <AddItemForm />
        </div>
      </PageHeader>

      <main className="mx-auto max-w-5xl px-5 pt-4">
        {isPending ? (
          <p role="status" className="font-semibold text-muted">
            Cargando tu lista…
          </p>
        ) : error || !data ? (
          <LoadError onRetry={() => void refetch()}>{errorMessage(error, "No se pudo cargar tu wishlist.")}</LoadError>
        ) : all.length === 0 ? (
          <EmptyState title="Todavía no guardaste nada.">
            <p>Pegá el enlace de algo que quieras comprar. Seguimos su precio y le podés poner una meta de ahorro.</p>
            <Button variant="plain" className="mt-4" onClick={() => document.getElementById("add-url")?.focus()}>
              <PlusIcon strokeWidth={3} />
              Agregar mi primer deseo
            </Button>
          </EmptyState>
        ) : (
          <>
            <h2 className="sr-only">Tus productos</h2>
            <div className="mb-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
              <SegmentedTabs<ListTab>
                label="Lista de deseos"
                idPrefix="wishlist"
                value={tab}
                onChange={setTab}
                className="w-full md:max-w-md"
                options={[
                  { value: "pending", label: `Pendientes (${pending.length})` },
                  { value: "purchased", label: `Comprados (${purchased.length})` },
                ]}
              />
              <CurrencyViewer baseCurrency={user.currencyCode} />
            </div>

            <div id="wishlist-panel" role="tabpanel" aria-labelledby={`wishlist-tab-${tab}`}>
              {shown.length > 0 ? (
                <ItemGrid items={shown} baseCurrency={user.currencyCode} />
              ) : tab === "pending" ? (
                <EmptyState title="No tenés deseos pendientes.">
                  <p>Todo lo que guardaste ya está comprado. Pegá otro enlace arriba para seguir sumando.</p>
                  <Button variant="plain" className="mt-4" onClick={() => setTab("purchased")}>
                    Ver comprados
                  </Button>
                </EmptyState>
              ) : (
                <EmptyState title="Todavía no marcaste nada como comprado.">
                  Cuando compres algo, tocá Opciones en su tarjeta y elegí «Marcar como comprado».
                </EmptyState>
              )}
            </div>
            <RatesCredit />
          </>
        )}
      </main>
    </AppShell>
  );
}

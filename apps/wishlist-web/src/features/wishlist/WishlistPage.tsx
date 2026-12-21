import { useState, type ReactNode } from "react";
import { ApiError } from "@finwish/api-client";
import type { WishlistItemView } from "@finwish/shared-types";
import { AppShell } from "../../components/AppShell";
import { Button, SegmentedTabs } from "../../components/ui";
import { useAuth } from "../../store/auth";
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

/** Tarjeta punteada para listas vacías: dice qué pasó y qué hacer, sin disculparse. */
function EmptyState({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="rounded-card border-pop border-dashed border-outline bg-surface p-8 text-center">
      <p className="font-display text-xl font-extrabold text-ink">{title}</p>
      {children ? <div className="mt-1 text-muted">{children}</div> : null}
    </div>
  );
}

/** Grilla de tarjetas: 2 columnas en celular, 3 desde `md`, 4 desde `lg`. Todas las tarjetas miden lo mismo. */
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
  const { data, isPending, error } = useWishlistItems();
  const [tab, setTab] = useState<ListTab>("pending");

  // La ruta ya está protegida, pero TypeScript no lo sabe: el user es `User | null`.
  if (!user) return null;

  const all = data?.items ?? [];
  const pending = all.filter((item) => item.status !== "PURCHASED");
  const purchased = all.filter((item) => item.status === "PURCHASED");
  const shown = tab === "pending" ? pending : purchased;

  return (
    <AppShell>
      <header className="relative overflow-hidden rounded-b-band bg-band pb-6 pt-6 text-white md:pb-8">
        <div aria-hidden="true" className="absolute -right-10 -top-12 h-40 w-40 rounded-full bg-band-accent" />
        <div className="relative mx-auto flex max-w-5xl flex-col gap-3.5 px-5">
          <div>
            <h1 className="font-display text-[28px] font-extrabold leading-tight">Mis deseos</h1>
            <p className="text-[13px] font-semibold text-band-text">
              {isPending ? "Cargando…" : data ? summary(pending, purchased.length) : "No pudimos cargar la lista"}
            </p>
          </div>
          <div className="max-w-2xl">
            <AddItemForm />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 pt-4">
        {isPending ? (
          <p role="status" className="font-semibold text-muted">
            Cargando tu lista…
          </p>
        ) : error || !data ? (
          <p role="alert" className="font-semibold text-ink">
            {error instanceof ApiError ? error.message : "No se pudo cargar tu wishlist."}
          </p>
        ) : all.length === 0 ? (
          <EmptyState title="Todavía no guardaste nada.">
            Pegá el enlace de un producto arriba y lo seguimos por vos.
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

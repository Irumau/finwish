import { ApiError } from "@finwish/api-client";
import type { WishlistItemView } from "@finwish/shared-types";
import { AppShell } from "../../components/AppShell";
import { useAuth } from "../../store/auth";
import { AddItemForm } from "./AddItemForm";
import { CurrencyViewer } from "./CurrencyViewer";
import { ItemCard } from "./ItemCard";
import { useWishlistItems } from "./hooks";

/**
 * La tarjeta destacada es la que más cerca está de lograrse: la meta sin completar con mayor avance.
 * Si ningún ítem tiene meta, se destaca el más reciente. (Cálculo solo para ordenar la pantalla.)
 */
function pickFeatured(items: WishlistItemView[]): WishlistItemView | undefined {
  const progress = (item: WishlistItemView) =>
    item.goal ? Number(item.goal.saved) / Number(item.goal.targetAmount) : 0;
  const [first, ...rest] = items.filter((item) => item.goal && !item.goal.reached);
  if (!first) return items[0];
  return rest.reduce((best, current) => (progress(current) > progress(best) ? current : best), first);
}

function summary(items: WishlistItemView[]): string {
  const total = `${items.length} ${items.length === 1 ? "producto" : "productos"}`;
  const buyable = items.filter((item) => item.trafficLight === "GREEN").length;
  if (buyable === 0) return total;
  return `${total} · ${buyable} ${buyable === 1 ? "ya es comprable" : "ya son comprables"}`;
}

export function WishlistPage() {
  const user = useAuth((s) => s.user);
  const { data, isPending, error } = useWishlistItems();

  // La ruta ya está protegida, pero TypeScript no lo sabe: el user es `User | null`.
  if (!user) return null;

  const items = data?.items ?? [];
  const featured = pickFeatured(items);

  return (
    <AppShell>
      <header className="relative overflow-hidden rounded-b-band bg-band pb-6 pt-6 text-white md:pb-8">
        <div aria-hidden="true" className="absolute -right-10 -top-12 h-40 w-40 rounded-full bg-band-accent" />
        <div className="relative mx-auto flex max-w-5xl flex-col gap-3.5 px-5">
          <div>
            <h1 className="font-display text-[28px] font-extrabold leading-tight">Mis deseos</h1>
            <p className="text-[13px] font-semibold text-band-text">
              {isPending ? "Cargando…" : data ? summary(items) : "No pudimos cargar la lista"}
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
        ) : items.length === 0 ? (
          <div className="rounded-card border-pop border-dashed border-outline bg-surface p-8 text-center">
            <p className="font-display text-xl font-extrabold text-ink">Todavía no guardaste nada.</p>
            <p className="mt-1 text-muted">Pegá el enlace de un producto arriba y lo seguimos por vos.</p>
          </div>
        ) : (
          <>
            <CurrencyViewer baseCurrency={user.currencyCode} />
            <h2 className="sr-only">Tus productos</h2>
            <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4">
              {featured ? <ItemCard item={featured} baseCurrency={user.currencyCode} featured /> : null}
              {items
                .filter((item) => item.id !== featured?.id)
                .map((item) => (
                  <ItemCard key={item.id} item={item} baseCurrency={user.currencyCode} />
                ))}
            </ul>
          </>
        )}
      </main>
    </AppShell>
  );
}

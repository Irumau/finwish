import { ApiError } from "@finwish/api-client";
import { Button } from "../../components/ui";
import { Logo } from "../../components/Logo";
import { api } from "../../services/api";
import { useAuth } from "../../store/auth";
import { AddItemForm } from "./AddItemForm";
import { ItemCard } from "./ItemCard";
import { useWishlistItems } from "./hooks";

export function WishlistPage() {
  const user = useAuth((s) => s.user);
  const clear = useAuth((s) => s.clear);
  const { data, isPending, error } = useWishlistItems();

  async function logout() {
    try {
      await api.auth.logout();
    } finally {
      clear();
    }
  }

  // La ruta ya está protegida, pero TypeScript no lo sabe: el user es `User | null`.
  if (!user) return null;

  return (
    <div className="min-h-screen bg-bg">
      <header className="rounded-b-band border-b-pop border-outline bg-band px-5 pb-8 pt-5 text-white">
        <div className="mx-auto max-w-5xl">
          <div className="flex items-center justify-between gap-4">
            <Logo onBand />
            <Button variant="plain" onClick={logout}>
              Salir
            </Button>
          </div>
          <h1 className="mt-6 font-display text-3xl font-extrabold leading-tight sm:text-4xl">
            Hola, {user.firstName}. ¿Qué querés conseguir?
          </h1>
          <div className="mt-5 max-w-2xl">
            <AddItemForm />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 py-8">
        {isPending ? (
          <p role="status" className="font-semibold text-muted">
            Cargando tu wishlist…
          </p>
        ) : error || !data ? (
          <p role="alert" className="font-semibold text-ink">
            {error instanceof ApiError ? error.message : "No se pudo cargar tu wishlist."}
          </p>
        ) : data.items.length === 0 ? (
          <div className="rounded-card border-pop border-dashed border-outline bg-surface p-8 text-center">
            <p className="font-display text-xl font-extrabold text-ink">Todavía no guardaste nada.</p>
            <p className="mt-1 text-muted">Pegá el enlace de un producto arriba y lo seguimos por vos.</p>
          </div>
        ) : (
          <ul className="grid gap-5 md:grid-cols-2">
            {data.items.map((item) => (
              <ItemCard key={item.id} item={item} baseCurrency={user.currencyCode} />
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}

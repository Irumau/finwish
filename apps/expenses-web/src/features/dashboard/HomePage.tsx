import { AppShell, APP_URLS, useAuth } from "@finwish/account";
import { EmptyState, LinkButton, PageHeader } from "@finwish/ui";

const today = () => {
  const text = new Date().toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
  return text.charAt(0).toUpperCase() + text.slice(1);
};

/** Inicio de la app de gastos. Por ahora saluda y lleva a la wishlist; el disponible y los registros van acá. */
export function HomePage() {
  const user = useAuth((s) => s.user);
  if (!user) return null;
  return (
    <AppShell>
      <PageHeader title={`¡Hola, ${user.firstName}!`} subtitle={today()} />
      <main className="mx-auto max-w-md px-5 pt-5">
        <EmptyState title="Todavía no podés anotar gastos.">
          <p>Estamos armando esta parte. Mientras tanto, tus deseos y metas te esperan en la wishlist.</p>
          <LinkButton href={APP_URLS.wishlist} className="mt-4">
            Ir a mi wishlist
          </LinkButton>
        </EmptyState>
      </main>
    </AppShell>
  );
}

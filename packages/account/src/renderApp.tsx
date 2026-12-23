import { StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { followThemeAcrossTabs } from "@finwish/ui";

/** Arranque común de las dos apps: datos del servidor, rutas y tema. */
export function renderApp(app: ReactNode) {
  // Los 4xx no se reintentan solos (no se arreglan repitiendo); los fallos de red sí, una vez.
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } },
  });
  followThemeAcrossTabs();

  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <BrowserRouter>{app}</BrowserRouter>
      </QueryClientProvider>
    </StrictMode>,
  );
}

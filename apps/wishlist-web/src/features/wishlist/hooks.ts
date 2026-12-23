import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { AdoptOfferInput, ManualProductDataInput, UpdateWishlistItemInput } from "@finwish/shared-types";
import { api } from "../../services/api";

export const itemsKey = ["wishlist", "items"] as const;
/** Metas que no financian ningún deseo (se pueden reutilizar). Cambia cuando se crea, quita o vincula una meta o un deseo. */
export const availableGoalsKey = ["wishlist", "goals", "available"] as const;

/**
 * Lista de ítems. El tipo del resultado sale del schema Zod que valida la respuesta
 * (listWishlistItemsResponseSchema), así que `data.items[0].trafficLight` ya viene tipado.
 * Mientras algún producto está PENDING (el worker lo está leyendo), vuelve a consultar cada 3 s.
 */
export function useWishlistItems() {
  return useQuery({
    queryKey: itemsKey,
    queryFn: () => api.wishlist.list(),
    refetchInterval: (query) =>
      query.state.data?.items.some((item) => item.product.scrapeStatus === "PENDING") ? 3000 : false,
  });
}

/** Tras cada cambio se invalida la lista y React Query la vuelve a pedir. */
function useRefreshItems() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: itemsKey }),
      queryClient.invalidateQueries({ queryKey: availableGoalsKey }),
    ]);
}

export function useAddItem() {
  const refresh = useRefreshItems();
  return useMutation({
    mutationFn: (url: string) => api.wishlist.add({ url }),
    onSuccess: refresh,
  });
}

/** Se queda con una oferta de la hoja de alternativas (sin volver a leer la tienda): la agrega o reemplaza el deseo actual. */
export function useAdoptOffer(itemId: string) {
  const refresh = useRefreshItems();
  return useMutation({
    mutationFn: (input: AdoptOfferInput) => api.wishlist.adoptOffer(itemId, input),
    onSuccess: refresh,
  });
}

export function useRemoveItem() {
  const refresh = useRefreshItems();
  return useMutation({
    mutationFn: (id: string) => api.wishlist.remove(id),
    onSuccess: refresh,
  });
}

export function useUpdateItem() {
  const refresh = useRefreshItems();
  return useMutation({
    mutationFn: (vars: { id: string; input: UpdateWishlistItemInput }) => api.wishlist.update(vars.id, vars.input),
    onSuccess: refresh,
  });
}

export function useSetManualData() {
  const refresh = useRefreshItems();
  return useMutation({
    mutationFn: (vars: { id: string; input: ManualProductDataInput }) =>
      api.wishlist.setManualData(vars.id, vars.input),
    onSuccess: refresh,
  });
}

export function useClearManualData() {
  const refresh = useRefreshItems();
  return useMutation({
    mutationFn: (id: string) => api.wishlist.clearManualData(id),
    onSuccess: refresh,
  });
}

export function useRetryScrape() {
  const refresh = useRefreshItems();
  return useMutation({
    mutationFn: (id: string) => api.wishlist.retryScrape(id),
    onSuccess: refresh, // el producto pasa a PENDING y la lista empieza a consultar cada 3 s
  });
}

/** Precios del producto en el último año. Cambia una vez por día, así que se reutiliza unos minutos. */
export function usePriceHistory(itemId: string) {
  return useQuery({
    queryKey: ["wishlist", "price-history", itemId],
    queryFn: () => api.wishlist.priceHistory(itemId),
    staleTime: 5 * 60_000,
  });
}

export const MAX_OFFER_POLLS = 10;

/**
 * Alternativas más baratas de un ítem. Al pedirlas, el API puede mandar al worker a buscarlas (`refreshing`):
 * en ese caso se vuelve a preguntar cada 5 s, hasta MAX_OFFER_POLLS veces (10 = unos 50 s, un poco más que el tope por proveedor del worker). Pasado ese límite se deja de esperar
 * (si no hay resultados, el API sigue diciendo `refreshing` en cada consulta y la espera sería eterna).
 * `searchAgain` borra lo consultado y arranca de cero, con el contador de intentos en 0.
 */
export function useOffers(itemId: string) {
  const queryClient = useQueryClient();
  const queryKey = ["wishlist", "offers", itemId] as const;
  const query = useQuery({
    queryKey,
    queryFn: () => api.wishlist.offers(itemId),
    staleTime: 60_000,
    refetchInterval: (q) =>
      q.state.data?.refreshing && q.state.dataUpdateCount < MAX_OFFER_POLLS ? 5000 : false,
  });
  return {
    ...query,
    /** true cuando se agotaron los intentos y el servidor sigue sin resultados. */
    gaveUp: (queryClient.getQueryState(queryKey)?.dataUpdateCount ?? 0) >= MAX_OFFER_POLLS,
    searchAgain: () => queryClient.resetQueries({ queryKey }),
  };
}

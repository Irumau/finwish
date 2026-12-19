import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { ManualProductDataInput } from "@finwish/shared-types";
import { api } from "../../services/api";

export const itemsKey = ["wishlist", "items"] as const;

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
  return () => queryClient.invalidateQueries({ queryKey: itemsKey });
}

export function useAddItem() {
  const refresh = useRefreshItems();
  return useMutation({
    mutationFn: (url: string) => api.wishlist.add({ url }),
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

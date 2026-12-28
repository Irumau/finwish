import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { NotificationsResponse } from "@finwish/shared-types";
import { api } from "./api";

const key = ["notifications"] as const;

/** Avisos de precio. Los usan la barra de abajo (en las dos apps) y la bandeja de la wishlist. */
export function useNotifications() {
  return useQuery({
    queryKey: key,
    queryFn: () => api.notifications.list(),
    // Los precios se revisan una vez por día: alcanza con mirar de nuevo al volver a la pestaña
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: true,
  });
}

/** Cuántos avisos no vio. Mientras carga o si falla, ninguno: es un dato de más, no algo que haya que explicar. */
export const useUnreadCount = () => useNotifications().data?.notifications.filter((n) => !n.read).length ?? 0;

export function useMarkNotificationsRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => api.notifications.markRead({ ids }),
    onSuccess: (_result, ids) =>
      queryClient.setQueryData<NotificationsResponse>(
        key,
        (data) => data && { notifications: data.notifications.map((n) => (ids.includes(n.id) ? { ...n, read: true } : n)) },
      ),
  });
}

/** Borra avisos de la bandeja. Desaparecen al tocar; si el servidor no pudo, vuelven. */
export function useDismissNotifications() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (ids: string[]) => api.notifications.dismiss({ ids }),
    onMutate: async (ids) => {
      await queryClient.cancelQueries({ queryKey: key });
      queryClient.setQueryData<NotificationsResponse>(
        key,
        (data) => data && { notifications: data.notifications.filter((n) => !ids.includes(n.id)) },
      );
    },
    // Salga bien o mal se vuelve a pedir: trae los que no entraban en la lista, o los que no se pudieron borrar
    onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
  });
}

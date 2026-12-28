import { z } from "zod";
import { PRICE_ALERT_KINDS } from "./price-alerts";

/** Cuántos avisos muestra la bandeja, del más nuevo al más viejo. */
export const NOTIFICATIONS_LIMIT = 30;
/** Pasado este tiempo un aviso deja de mostrarse solo: una oferta de hace un mes ya no dice nada. */
export const NOTIFICATIONS_DAYS = 30;

/** Un aviso de precio. Los precios van en la moneda de la tienda: es donde de verdad bajan. */
export const notificationSchema = z.object({
  id: z.uuid(),
  itemId: z.uuid(),
  kind: z.enum(PRICE_ALERT_KINDS),
  title: z.string().nullable(),
  storeName: z.string().nullable(),
  url: z.string(),
  imageUrl: z.string().nullable(),
  /** Precio en el momento del aviso. */
  price: z.string(),
  currency: z.string(),
  /** Precio cuando se guardó el deseo; null en los avisos viejos. */
  savedPrice: z.string().nullable(),
  /** Precio de ahora, si sigue en la misma moneda. */
  currentPrice: z.string().nullable(),
  createdAt: z.string(),
  read: z.boolean(),
});
export const notificationsResponseSchema = z.object({ notifications: z.array(notificationSchema) });

/** Avisos sobre los que se hace algo (marcar como vistos o borrar). */
export const notificationIdsSchema = z.object({ ids: z.array(z.uuid()).min(1).max(NOTIFICATIONS_LIMIT) });

export type NotificationView = z.infer<typeof notificationSchema>;
export type NotificationsResponse = z.infer<typeof notificationsResponseSchema>;
export type NotificationIdsInput = z.infer<typeof notificationIdsSchema>;

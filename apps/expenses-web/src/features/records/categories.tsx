import type { ReactNode } from "react";
import type { RecordView } from "@finwish/shared-types";
import { StrokeIcon, TagIcon } from "@finwish/ui";

type RecordType = RecordView["type"];

/**
 * Categorías que se ofrecen de entrada. La API guarda el nombre en minúsculas y acepta cualquiera: las que la persona
 * inventa aparecen después entre las suyas, con el ícono de etiqueta.
 */
export const PRESETS: Record<RecordType, string[]> = {
  EXPENSE: [
    "comida", "supermercado", "transporte", "salidas", "alquiler", "servicios", "salud", "compras",
    "suscripciones", "educación", "regalos", "viajes", "mascotas", "otros",
  ],
  INCOME: ["sueldo", "trabajo extra", "ventas", "regalos", "otros"],
};

/** Las que suelen repetirse todos los meses: se anotan como gasto fijo salvo que se destilde. */
export const USUALLY_FIXED = new Set(["alquiler", "servicios", "suscripciones"]);

const ICONS: Record<string, ReactNode> = {
  comida: <path d="M4 8h12v6a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4zM16 10h2a2 2 0 0 1 0 4h-2M7 3v2M11 3v2" />,
  supermercado: <path d="M3 4h2l2.4 11h10.2L20 7H6M9 20h.01M17 20h.01" />,
  transporte: <path d="M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v11H4zM4 11h16M8 20v-3M16 20v-3" />,
  salidas: <path d="M5 4h14l-7 8zM12 12v7M8 20h8" />,
  alquiler: <path d="M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  servicios: <path d="M13 3L5 14h6l-1 7 8-11h-6z" />,
  salud: <path d="M9 4h6v5h5v6h-5v5H9v-5H4V9h5z" />,
  compras: <path d="M5 8h14l-1 12H6zM9 8V6a3 3 0 0 1 6 0v2" />,
  suscripciones: <path d="M20 11a8 8 0 0 0-14.5-4M4 4v4h4M4 13a8 8 0 0 0 14.5 4M20 20v-4h-4" />,
  educación: <path d="M12 6c-2-1.5-5-2-8-2v14c3 0 6 .5 8 2 2-1.5 5-2 8-2V4c-3 0-6 .5-8 2zM12 6v14" />,
  regalos: <path d="M4 12h16v8H4zM3 8h18v4H3zM12 8v12M12 8c-5 0-5-5-2-5 2 0 2 3 2 5zM12 8c5 0 5-5 2-5-2 0-2 3-2 5z" />,
  viajes: <path d="M4 8h16v11H4zM9 8V5h6v3M9 12v3M15 12v3" />,
  mascotas: <path d="M12 12c-3 0-5 3-5 5s2 3 5 2c3 1 5 0 5-2s-2-5-5-5zM6 10h.01M9.5 6h.01M14.5 6h.01M18 10h.01" />,
  sueldo: <path d="M3 7h18v11H3zM12 10.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM6 10h.01M18 15h.01" />,
  "trabajo extra": <path d="M4 8h16v11H4zM9 8V5h6v3M4 13h16" />,
  ventas: <path d="M4 17l5-5 4 3 7-8M15 7h5v5" />,
  otros: <path d="M6 12h.01M12 12h.01M18 12h.01" />,
};

export function CategoryIcon({ category, size = 20 }: { category: string; size?: number }) {
  const shape = ICONS[category];
  return shape ? <StrokeIcon size={size}>{shape}</StrokeIcon> : <TagIcon size={size} />;
}

/** "trabajo extra" → "Trabajo extra". */
export const categoryLabel = (category: string) => category.charAt(0).toUpperCase() + category.slice(1);

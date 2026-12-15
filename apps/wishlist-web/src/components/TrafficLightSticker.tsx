import type { ReactNode } from "react";
import type { TrafficLight } from "@finwish/shared-types";

/** Semáforo de compra. Nunca se comunica solo con color: siempre lleva ícono y texto. */
const CONFIG: Record<TrafficLight, { text: string; bg: string; icon: ReactNode }> = {
  GREEN: {
    text: "Comprable hoy",
    bg: "bg-semaphore-green",
    icon: <path d="M5 12.5l4.2 4.2L19 7" />,
  },
  YELLOW: {
    text: "Falta poco",
    bg: "bg-semaphore-yellow",
    icon: <path d="M7 4h10M7 20h10M8 4c0 5 8 5 8 8s-8 3-8 8" />,
  },
  RED: {
    text: "Fuera de presupuesto",
    bg: "bg-semaphore-red",
    icon: <path d="M6 12h12" />,
  },
};

export function TrafficLightSticker({ light }: { light: TrafficLight }) {
  const { text, bg, icon } = CONFIG[light];
  return (
    <span
      className={`inline-flex -rotate-2 items-center gap-1.5 rounded-chip border-pop border-outline px-2.5 py-1 text-sm font-bold text-on-pink ${bg}`}
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {icon}
      </svg>
      {text}
    </span>
  );
}

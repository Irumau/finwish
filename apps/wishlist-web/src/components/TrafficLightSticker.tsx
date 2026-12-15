import type { ReactNode } from "react";
import type { TrafficLight } from "@finwish/shared-types";

/** Semáforo de compra. Nunca se comunica solo con color: siempre lleva ícono y texto. */
const CONFIG: Record<TrafficLight, { text: string; bg: string; icon: ReactNode }> = {
  GREEN: {
    text: "Comprable hoy",
    bg: "bg-semaphore-green",
    icon: <path d="M5 13l4 4L19 7" />,
  },
  YELLOW: {
    text: "Falta poco",
    bg: "bg-semaphore-yellow",
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
  },
  RED: {
    text: "Fuera de presupuesto",
    bg: "bg-semaphore-red",
    icon: <path d="M6 6l12 12M18 6L6 18" />,
  },
};

export function TrafficLightSticker({ light }: { light: TrafficLight }) {
  const { text, bg, icon } = CONFIG[light];
  return (
    <span
      className={`inline-flex h-[26px] items-center gap-1 whitespace-nowrap rounded-chip border-pop border-outline px-2 text-[11px] font-bold text-on-pink ${bg}`}
    >
      <svg
        width="12"
        height="12"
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

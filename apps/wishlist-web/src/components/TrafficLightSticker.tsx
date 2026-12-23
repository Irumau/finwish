import type { ReactNode } from "react";
import type { TrafficLight } from "@finwish/shared-types";
import { Chip } from "@finwish/ui";

/** Semáforo de compra. Nunca se comunica solo con color: siempre lleva ícono y texto. */
const CONFIG: Record<TrafficLight, { text: string; tone: "green" | "yellow" | "red"; icon: ReactNode }> = {
  GREEN: {
    text: "Comprable hoy",
    tone: "green",
    icon: <path d="M5 13l4 4L19 7" />,
  },
  YELLOW: {
    text: "Falta poco",
    tone: "yellow",
    icon: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </>
    ),
  },
  RED: {
    text: "Fuera de presupuesto",
    tone: "red",
    icon: <path d="M6 6l12 12M18 6L6 18" />,
  },
};

export function TrafficLightSticker({ light }: { light: TrafficLight }) {
  const { text, tone, icon } = CONFIG[light];
  return (
    <Chip tone={tone} className="min-h-[26px] leading-tight">
      <svg
        width="12"
        height="12"
        className="shrink-0"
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
    </Chip>
  );
}

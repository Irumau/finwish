import type { ReactNode } from "react";

const TONES = {
  green: "bg-semaphore-green text-on-pink",
  yellow: "bg-semaphore-yellow text-on-pink",
  red: "bg-semaphore-red text-on-pink",
  neutral: "bg-track text-ink",
  outline: "border-dashed text-ink",
};

/** Etiqueta corta con borde. El color nunca va solo: el texto (o un ícono con texto) tiene que decir lo mismo. */
export function Chip({ tone, className = "", children }: { tone: keyof typeof TONES; className?: string; children: ReactNode }) {
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1 rounded-chip border-pop border-outline px-2 py-0.5 text-xs font-bold ${TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

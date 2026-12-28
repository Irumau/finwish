import type { ReactNode } from "react";

export type IconProps = { size?: number; /** Subirlo en tamaños chicos (12 px), donde el trazo normal se pierde. */ strokeWidth?: number };

/** Base de los íconos de trazo (24×24, `currentColor`) para botones y filas de menú. Siempre decorativos: el texto va al lado. */
export function StrokeIcon({ size = 20, strokeWidth = 2.4, children }: IconProps & { children: ReactNode }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const PencilIcon = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M4 20h4L19.5 8.5a2.1 2.1 0 0 0-3-3L5 17v3z" />
    <path d="M14.5 7.5l3 3" />
  </StrokeIcon>
);
export const ChevronLeftIcon = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M15 6l-6 6 6 6" />
  </StrokeIcon>
);
export const PlusIcon = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M12 5v14M5 12h14" />
  </StrokeIcon>
);
export const MinusIcon = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M5 12h14" />
  </StrokeIcon>
);
export const ChevronRightIcon = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M9 6l6 6-6 6" />
  </StrokeIcon>
);
export const CheckIcon = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </StrokeIcon>
);
export const BellIcon = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z" />
    <path d="M10 21h4" />
  </StrokeIcon>
);
export const TrashIcon = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
  </StrokeIcon>
);
export const CoinsIcon = (p: IconProps) => (
  <StrokeIcon {...p}>
    <ellipse cx="12" cy="6" rx="7" ry="3" />
    <path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" />
  </StrokeIcon>
);
export const TagIcon = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M3 12V4h8l10 10-8 8L3 12z" />
    <circle cx="7.5" cy="8.5" r="1" />
  </StrokeIcon>
);
export const RefreshIcon = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M20 11a8 8 0 0 0-14.5-4M4 4v4h4M4 13a8 8 0 0 0 14.5 4M20 20v-4h-4" />
  </StrokeIcon>
);
export const ChartIcon = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M4 4v16h16M8 9l4 4 3-3 5 6" />
  </StrokeIcon>
);
export const ArrowDownIcon = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M12 5v14M6 13l6 6 6-6" />
  </StrokeIcon>
);
export const ExternalIcon = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
  </StrokeIcon>
);
export const SparkIcon = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9z" />
  </StrokeIcon>
);
/** Llama de la racha. Va rellena, por eso no usa StrokeIcon. */
export const FlameIcon = ({ size = 20 }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M12 2c1 4 5 5.5 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.5 1 2 2 2 0-3-1-5 1-8z" />
  </svg>
);
export const SearchIcon = (p: IconProps) => (
  <StrokeIcon {...p}>
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="M15.5 15.5L21 21" />
  </StrokeIcon>
);
export const CloseIcon = (p: IconProps) => (
  <StrokeIcon {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </StrokeIcon>
);

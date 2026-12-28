import type { CSSProperties, InputHTMLAttributes } from "react";

/**
 * Control deslizante del estilo Pop: riel con borde, tramo recorrido en violeta y perilla rosa con sombra dura que se
 * hunde al arrastrarla, como los botones. Es un `range` real: el teclado y los lectores de pantalla andan solos.
 * El aspecto está en `theme/base.css` (`.pop-slider`).
 */
export function Slider({
  value,
  min,
  max,
  onValue,
  className = "",
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "min" | "max" | "onChange"> & {
  value: number;
  min: number;
  max: number;
  onValue: (value: number) => void;
}) {
  return (
    <input
      {...props}
      type="range"
      min={min}
      max={max}
      value={value}
      onChange={(e) => onValue(Number(e.target.value))}
      style={{ "--done": (value - min) / (max - min) } as CSSProperties}
      className={`pop-slider ${className}`}
    />
  );
}

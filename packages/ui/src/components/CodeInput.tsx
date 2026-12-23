import type { InputHTMLAttributes } from "react";
import { TextInput } from "./fields";

/**
 * Campo para el código de 6 dígitos. Un solo input (no seis casillas): así funcionan el pegado,
 * el autocompletado del teléfono ("Desde Mensajes/Correo") y los lectores de pantalla.
 */
export function CodeInput({
  value,
  onValueChange,
  className = "",
  ...props
}: Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange"> & {
  value: string;
  onValueChange: (value: string) => void;
}) {
  return (
    <TextInput
      inputMode="numeric"
      autoComplete="one-time-code"
      pattern="[0-9]*"
      maxLength={6}
      placeholder="000000"
      value={value}
      onChange={(e) => onValueChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
      className={`h-16 text-center font-display text-[32px] font-extrabold tracking-[0.35em] placeholder:tracking-[0.35em] ${className}`}
      {...props}
    />
  );
}

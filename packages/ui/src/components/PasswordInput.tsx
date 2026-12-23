import { useState, type InputHTMLAttributes } from "react";
import { TextInput } from "./fields";

/** Campo de contraseña con botón Mostrar/Ocultar (≥44 px de alto para el pulgar). */
export function PasswordInput({ className = "", ...props }: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <TextInput type={visible ? "text" : "password"} className={`pr-24 ${className}`} {...props} />
      <button
        type="button"
        aria-pressed={visible}
        onClick={() => setVisible((v) => !v)}
        className="absolute right-1.5 top-1/2 inline-flex min-h-touch -translate-y-1/2 items-center rounded-chip px-3 text-sm font-bold text-brand-link"
      >
        {visible ? "Ocultar" : "Mostrar"}
      </button>
    </div>
  );
}

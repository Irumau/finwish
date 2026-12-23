import { Button } from "./Button";

/** "Reenviar código", deshabilitado mientras corre la espera entre envíos. `left` sale de `useCountdown`. */
export function ResendCodeButton({ left, disabled = false, onResend }: { left: number; disabled?: boolean; onResend: () => void }) {
  return (
    <Button variant="plain" className="w-full" disabled={disabled || left > 0} onClick={onResend}>
      {left > 0 ? `Reenviar código en ${left} s` : "Reenviar código"}
    </Button>
  );
}

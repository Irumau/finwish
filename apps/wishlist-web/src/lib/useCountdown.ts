import { useCallback, useEffect, useState } from "react";

/** Cuenta regresiva en segundos (para el "Reenviar código en 42 s"). `restart` la vuelve a empezar. */
export function useCountdown(initialSeconds = 0) {
  const [left, setLeft] = useState(initialSeconds);

  useEffect(() => {
    if (left <= 0) return;
    const timer = window.setTimeout(() => setLeft((n) => n - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [left]);

  const restart = useCallback((seconds: number) => setLeft(seconds), []);
  return { left, restart };
}

/** Cuánto se usó de una parte. Pasarse la pinta de amarillo, nunca de rojo: los topes son blandos. */
export function Bar({ used, target, saving = false }: { used: number; target: number; saving?: boolean }) {
  const percent = target > 0 ? Math.min(100, (used / target) * 100) : used > 0 ? 100 : 0;
  const over = used > target;
  const color = saving ? (used >= target && target > 0 ? "bg-semaphore-green" : "bg-brand-pink") : over ? "bg-semaphore-yellow" : "bg-brand-purple";
  // Los importes van escritos al lado, así que la barra es solo un dibujo
  return (
    <div aria-hidden="true" className="h-3.5 overflow-hidden rounded-full border-pop border-outline bg-track">
      <div className={`h-full ${color}`} style={{ width: `${percent}%` }} />
    </div>
  );
}

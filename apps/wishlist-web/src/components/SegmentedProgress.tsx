/**
 * Barra de ahorro en 10 segmentos: morado = completo, rosado = el que está en curso, gris = falta.
 * `percent` es solo para dibujar; los importes se muestran con los valores exactos del API.
 */
export function SegmentedProgress({
  percent,
  label,
  small = false,
}: {
  percent: number;
  label: string;
  small?: boolean;
}) {
  const full = Math.floor(percent / 10);
  const inProgress = percent % 10 > 0 && full < 10;
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      className={`grid grid-cols-10 ${small ? "gap-0.5" : "gap-1"}`}
    >
      {Array.from({ length: 10 }, (_, index) => (
        <span
          key={index}
          className={`${small ? "h-2 rounded-[3px]" : "h-3 rounded"} ${
            index < full ? "bg-brand-purple" : index === full && inProgress ? "bg-brand-pink" : "bg-track"
          }`}
        />
      ))}
    </div>
  );
}

import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { formatMoney } from "../../lib/format";

export type ChartPoint = { price: number; at: number };

const HEIGHT = 190;
const TOP = 14;
const BOTTOM = 26;
const RIGHT = 12;

const shortDay = (at: number) => new Date(at).toLocaleDateString("es-AR", { day: "numeric", month: "short" });
const tickText = (value: number) => new Intl.NumberFormat("es-AR", { maximumFractionDigits: 2 }).format(value);

/** De 2 a 4 líneas de referencia en números redondos que cubren todos los precios. */
function niceTicks(min: number, max: number): number[] {
  const pad = max === min ? Math.max(max * 0.05, 0.5) : 0;
  const low = min - pad;
  const high = max + pad;
  const raw = (high - low) / 2;
  const unit = 10 ** Math.floor(Math.log10(raw));
  const step = ([1, 2, 5, 10].find((m) => m * unit >= raw) ?? 10) * unit;
  const first = Math.floor(low / step);
  const last = Math.ceil(high / step);
  return Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(12)));
}

/**
 * Línea de precio en escalones: entre una lectura y la siguiente el precio se mantuvo, no fue cambiando de a poco.
 * La línea punteada marca el precio de cuando se guardó el deseo. Se recorre con el dedo, el mouse o las flechas.
 */
export function PriceChart({ points, savedPrice, currency }: { points: ChartPoint[]; savedPrice: number | null; currency: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState<number | null>(null);
  const helpId = useId();

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const first = points[0];
  const last = points[points.length - 1];
  if (!first || !last) return null;

  const prices = points.map((p) => p.price);
  const reference = savedPrice === null ? [] : [savedPrice];
  const ticks = niceTicks(Math.min(...prices, ...reference), Math.max(...prices, ...reference));
  const low = ticks[0] ?? 0;
  const high = ticks[ticks.length - 1] ?? 1;
  const left = Math.max(...ticks.map((t) => tickText(t).length)) * 6.6 + 8;

  const x = (at: number) => left + ((at - first.at) / Math.max(1, last.at - first.at)) * (width - left - RIGHT);
  const y = (price: number) => TOP + ((high - price) / (high - low)) * (HEIGHT - TOP - BOTTOM);
  const path = points.map((p, i) => (i === 0 ? `M${x(p.at)},${y(p.price)}` : `H${x(p.at)}V${y(p.price)}`)).join("");

  function pick(event: PointerEvent<SVGSVGElement>) {
    const px = event.clientX - event.currentTarget.getBoundingClientRect().left;
    let best = 0;
    points.forEach((p, i) => {
      if (Math.abs(x(p.at) - px) < Math.abs(x((points[best] ?? p).at) - px)) best = i;
    });
    setActive(best);
  }

  function onKeyDown(event: KeyboardEvent) {
    const now = active ?? points.length - 1;
    const next = { ArrowLeft: now - 1, ArrowRight: now + 1, Home: 0, End: points.length - 1 }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    setActive(Math.min(points.length - 1, Math.max(0, next)));
  }

  const shown = active === null ? undefined : points[active];
  const marker = shown ?? last;
  const label = shown ? `${shortDay(shown.at)}: ${formatMoney(String(shown.price), currency)}` : "";

  return (
    <div ref={box} className="relative w-full min-w-0" style={{ height: HEIGHT }}>
      {width > 0 ? (
        <svg
          width={width}
          height={HEIGHT}
          role="img"
          tabIndex={0}
          aria-label={`Precio del ${shortDay(first.at)} al ${shortDay(last.at)}: de ${formatMoney(String(first.price), currency)} a ${formatMoney(String(last.price), currency)}`}
          aria-describedby={helpId}
          className="block touch-pan-y select-none rounded-chip"
          onPointerDown={pick}
          onPointerMove={pick}
          onPointerLeave={() => setActive(null)}
          onKeyDown={onKeyDown}
          onBlur={() => setActive(null)}
        >
          {ticks.map((t) => (
            <g key={t}>
              <line x1={left} x2={width - RIGHT} y1={y(t)} y2={y(t)} stroke="var(--color-track)" strokeWidth="1" />
              <text x={left - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="var(--color-muted)" style={{ fontVariantNumeric: "tabular-nums" }}>
                {tickText(t)}
              </text>
            </g>
          ))}
          {savedPrice !== null ? (
            <line
              x1={left}
              x2={width - RIGHT}
              y1={y(savedPrice)}
              y2={y(savedPrice)}
              stroke="var(--color-muted)"
              strokeWidth="2"
              strokeDasharray="5 5"
            />
          ) : null}
          <path d={path} fill="none" stroke="var(--color-purple)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          {shown ? (
            <line x1={x(shown.at)} x2={x(shown.at)} y1={TOP} y2={HEIGHT - BOTTOM} stroke="var(--color-outline)" strokeWidth="1" />
          ) : null}
          <circle cx={x(marker.at)} cy={y(marker.price)} r="5.5" fill="var(--color-pink)" stroke="var(--color-outline)" strokeWidth="2" />
          <text x={left} y={HEIGHT - 6} fontSize="11" fill="var(--color-muted)">
            {shortDay(first.at)}
          </text>
          <text x={width - RIGHT} y={HEIGHT - 6} textAnchor="end" fontSize="11" fill="var(--color-muted)">
            {shortDay(last.at)}
          </text>
        </svg>
      ) : null}
      {shown ? (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-3 whitespace-nowrap rounded-chip border-pop border-outline bg-surface px-2 py-0.5 text-xs font-bold text-ink"
          style={x(shown.at) > width / 2 ? { right: Math.max(0, width - x(shown.at) - 40) } : { left: Math.max(0, x(shown.at) - 40) }}
        >
          {label}
        </div>
      ) : null}
      <span id={helpId} className="sr-only">
        Usá las flechas izquierda y derecha para recorrer los precios.
      </span>
      <span role="status" className="sr-only">
        {label}
      </span>
    </div>
  );
}

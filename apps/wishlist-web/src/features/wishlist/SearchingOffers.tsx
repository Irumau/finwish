import { useEffect, useState } from "react";
import { SearchIcon } from "@finwish/ui";
import { ProductImage } from "../../components/ProductImage";

const TITLE = "Buscando ofertas";
/** Lo que hace el servidor, en orden. El último queda fijo: si tarda, se avisa en vez de volver a empezar. */
const STEPS = [
  "Mirando qué venden otras tiendas",
  "Comparando los precios con tu deseo",
  "Descartando otros modelos",
  "Algunas tiendas tardan más en responder",
];
const STEP_MS = 4000;

/** La búsqueda en curso: una lupa recorre e ilumina el producto, el título ondea y el texto cuenta qué se está haciendo. */
export function SearchingOffers({ imageUrl }: { imageUrl: string | null }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (step === STEPS.length - 1) return;
    const timer = setTimeout(() => setStep(step + 1), STEP_MS);
    return () => clearTimeout(timer);
  }, [step]);

  return (
    <>
      <div className="flex flex-col items-center gap-3 rounded-card border-pop border-outline bg-track px-4 py-6 text-center">
        <p role="status" className="sr-only">
          Buscando ofertas en otras tiendas. Puede tardar unos segundos.
        </p>
        <div aria-hidden="true" className="relative">
          <ProductImage src={imageUrl} className="h-28 w-28 rounded-card" />
          {/* La foto queda en penumbra y una luz, con el mismo recorrido que la lupa, la va iluminando */}
          <div
            className="absolute inset-[2px] flex items-center justify-center overflow-hidden rounded-[20px]"
            style={{ background: "linear-gradient(145deg, rgb(91 43 209 / 0.55), rgb(27 16 51 / 0.85))" }}
          >
            <span
              className="h-24 w-24 shrink-0 animate-scan rounded-full"
              style={{ background: "radial-gradient(circle, rgb(255 255 255 / 0.6) 25%, rgb(255 143 203 / 0.35) 50%, transparent 70%)" }}
            />
          </div>
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="relative flex h-12 w-12 animate-scan items-center justify-center overflow-hidden rounded-full border-pop border-outline bg-brand-pink text-on-pink shadow-pop-sm">
              <SearchIcon size={24} strokeWidth={3} />
              <span className="absolute inset-y-0 left-0 w-1/4 animate-glint bg-white/60 blur-[1px] motion-reduce:hidden" />
            </span>
          </div>
        </div>
        <div aria-hidden="true">
          <p className="whitespace-pre font-display text-xl font-extrabold">
            {[...TITLE].map((letter, i) => (
              <span key={i} className="inline-block animate-wave" style={{ animationDelay: `${i * 70}ms` }}>
                {letter}
              </span>
            ))}
          </p>
          <p key={step} className="mt-1 min-h-[1.25rem] animate-swap text-sm font-semibold text-muted">
            {STEPS[step]}
          </p>
        </div>
      </div>
      <OfferPlaceholders />
    </>
  );
}

/** El lugar que van a ocupar las ofertas. */
export function OfferPlaceholders() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3">
      {[0, 1].map((i) => (
        <div
          key={i}
          className="flex animate-pulse gap-3 rounded-card border-pop border-dashed border-outline bg-surface p-3"
          style={{ animationDelay: `${i * 300}ms` }}
        >
          <div className="h-20 w-20 shrink-0 rounded-chip bg-track" />
          <div className="flex flex-1 flex-col gap-2 pt-1">
            <div className="h-3 w-1/3 rounded bg-track" />
            <div className="h-3 w-11/12 rounded bg-track" />
            <div className="h-5 w-1/2 rounded bg-track" />
          </div>
        </div>
      ))}
    </div>
  );
}

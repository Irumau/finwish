import { Logo } from "../../components/Logo";

/**
 * Banda morada del acceso: marca, promesa y una tarjeta de ejemplo.
 * La tarjeta es decorativa (aria-hidden) y usa colores fijos: siempre va sobre la banda,
 * así que no cambia con el tema. Sin cifras inventadas: solo muestra cómo se ve un deseo.
 */
export function AuthHero() {
  return (
    <section className="relative overflow-hidden rounded-b-band bg-band px-6 pb-16 pt-8 text-white md:flex md:min-h-screen md:flex-col md:justify-center md:rounded-b-none md:rounded-r-band md:px-14 md:pb-8">
      <div aria-hidden="true" className="absolute -right-12 -top-16 h-44 w-44 rounded-full bg-band-accent" />
      <div aria-hidden="true" className="absolute -bottom-6 -left-10 h-28 w-28 rounded-full bg-band-deep" />

      <div className="relative mx-auto flex w-full max-w-md flex-col gap-5 md:mx-0">
        <Logo onBand size={40} />

        <div className="flex flex-col gap-2">
          <h1 className="font-display text-[30px] font-extrabold leading-[1.05] tracking-[-0.02em] md:text-5xl">
            Ahorrá para lo que de verdad querés.
          </h1>
          <p className="max-w-[34ch] text-[15px] font-semibold text-band-text">
            Anotá tus gastos, guardá tus deseos y mirá cuánto falta para comprarlos.
          </p>
        </div>

        <div
          aria-hidden="true"
          className="w-60 -rotate-2 self-start rounded-[20px] border-2 border-[#1B1033] bg-white p-3 text-[#1B1033] shadow-[4px_4px_0_#1B1033]"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] border-2 border-[#1B1033] bg-[#EFE7FF] text-[#5B2BD1]">
              <svg
                width="24"
                height="24"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
                <rect x="3" y="14" width="4" height="6" rx="1.5" />
                <rect x="17" y="14" width="4" height="6" rx="1.5" />
              </svg>
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-bold text-[#4A3F66]">Tu próximo deseo</p>
              <p className="font-display text-lg font-extrabold leading-tight">Ya casi es tuyo</p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-10 gap-0.5">
            {Array.from({ length: 10 }, (_, i) => (
              <span
                key={i}
                className={`h-2 rounded-[3px] ${i < 7 ? "bg-[#5B2BD1]" : i === 7 ? "bg-[#FF6FB5]" : "bg-[#EFE7FF]"}`}
              />
            ))}
          </div>
          <span className="mt-3 inline-flex h-[26px] items-center gap-1 rounded-[10px] border-2 border-[#1B1033] bg-[#FFE08A] px-2 text-[11px] font-bold">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
            Falta poco
          </span>
        </div>
      </div>
    </section>
  );
}

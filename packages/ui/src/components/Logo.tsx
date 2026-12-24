/** Cada app sirve estos archivos desde su propia carpeta: "/brand/…" o "/wishlist/brand/…". */
const brand = (file: string) => `${import.meta.env.BASE_URL}brand/${file}`;

/**
 * Isotipo (imagen) + nombre en texto. El nombre va en HTML y no dentro del SVG porque un SVG
 * cargado con <img> no recibe las fuentes de la página y se vería con otra tipografía.
 * En la banda morada se usa el isotipo "oscuro" y el nombre en blanco/rosado.
 */
export function Logo({ onBand = false, size = 36 }: { onBand?: boolean; size?: number }) {
  const mark = { width: size, height: size };
  return (
    <span className="inline-flex items-center gap-2">
      {onBand ? (
        <img src={brand("finwish-isotipo-oscuro.svg")} alt="" aria-hidden="true" {...mark} />
      ) : (
        <>
          <img className="logo-light" src={brand("finwish-isotipo.svg")} alt="" aria-hidden="true" {...mark} />
          <img className="logo-dark" src={brand("finwish-isotipo-oscuro.svg")} alt="" aria-hidden="true" {...mark} />
        </>
      )}
      <span className="font-display font-extrabold tracking-[-0.03em]" style={{ fontSize: size * 0.8 }}>
        <span className={onBand ? "text-white" : "text-ink"}>Fin</span>
        <span className={onBand ? "text-brand-pink" : "text-brand-purple"}>Wish</span>
      </span>
    </span>
  );
}

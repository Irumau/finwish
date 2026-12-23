import type { ReactNode } from "react";

/** Banda violeta de las pantallas con sesión: título, una línea de resumen y, si hace falta, algo más debajo. */
export function PageHeader({
  title,
  subtitle,
  wide = false,
  children,
}: {
  title: string;
  subtitle: ReactNode;
  /** Ancho de las pantallas con grilla; sin esto, el de las de una columna. */
  wide?: boolean;
  children?: ReactNode;
}) {
  return (
    <header className={`relative overflow-hidden rounded-b-band bg-band pb-6 pt-6 text-white ${wide ? "md:pb-8" : ""}`}>
      <div aria-hidden="true" className="absolute -right-10 -top-12 h-40 w-40 rounded-full bg-band-accent" />
      <div className={`relative mx-auto flex flex-col gap-3.5 px-5 ${wide ? "max-w-5xl" : "max-w-md"}`}>
        <div>
          <h1 className="font-display text-[28px] font-extrabold leading-tight">{title}</h1>
          <p className="text-[13px] font-semibold text-band-text">{subtitle}</p>
        </div>
        {children}
      </div>
    </header>
  );
}

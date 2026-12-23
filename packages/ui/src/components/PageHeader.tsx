import type { ReactNode } from "react";

/** Banda violeta de las pantallas con sesión: título, una línea de resumen y, si hace falta, algo más debajo. */
export function PageHeader({
  title,
  subtitle,
  aside,
  wide = false,
  children,
}: {
  title: string;
  subtitle: ReactNode;
  /** Algo corto a la derecha del título (la racha). El título se achica para dejarle lugar. */
  aside?: ReactNode;
  /** Ancho de las pantallas con grilla; sin esto, el de las de una columna. */
  wide?: boolean;
  children?: ReactNode;
}) {
  return (
    <header className={`relative overflow-hidden rounded-b-band bg-band pb-6 pt-6 text-white ${wide ? "md:pb-8" : ""}`}>
      <div aria-hidden="true" className="absolute -right-10 -top-12 h-40 w-40 rounded-full bg-band-accent" />
      <div className={`relative mx-auto flex flex-col gap-3.5 px-5 ${wide ? "max-w-5xl" : "max-w-md"}`}>
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h1 className={`break-words font-display font-extrabold leading-tight ${aside ? "text-[22px] min-[380px]:text-[26px]" : "text-[28px]"}`}>
              {title}
            </h1>
            <p className="text-[13px] font-semibold text-band-text">{subtitle}</p>
          </div>
          {aside ? <div className="shrink-0">{aside}</div> : null}
        </div>
        {children}
      </div>
    </header>
  );
}

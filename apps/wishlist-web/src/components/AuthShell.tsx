import type { ReactNode } from "react";
import { Logo } from "./Logo";

/**
 * Marco de las pantallas cortas de acceso (verificar correo, recuperar contraseña):
 * banda violeta con el logo y una tarjeta que la pisa. Mobile first: en pantallas grandes
 * la tarjeta queda centrada.
 */
export function AuthShell({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-bg">
      <header className="relative overflow-hidden rounded-b-band bg-band px-6 pb-16 pt-8 text-white">
        <div aria-hidden="true" className="absolute -right-12 -top-16 h-40 w-40 rounded-full bg-band-accent" />
        <div aria-hidden="true" className="absolute -bottom-8 -left-10 h-24 w-24 rounded-full bg-band-deep" />
        <div className="relative mx-auto w-full max-w-md">
          <Logo onBand size={36} />
        </div>
      </header>

      <main className="px-5 pb-[max(2.5rem,env(safe-area-inset-bottom))]">
        <div className="relative mx-auto -mt-9 w-full max-w-md rounded-card border-pop border-outline bg-surface p-5 shadow-pop">
          <h1 className="font-display text-2xl font-extrabold text-ink">{title}</h1>
          {intro ? <p className="mt-2 text-muted">{intro}</p> : null}
          <div className="mt-5">{children}</div>
        </div>
      </main>
    </div>
  );
}

/** Mensaje de error (rojo) o de aviso (verde) con el mismo aspecto en todas las pantallas. */
export function Notice({ tone, children }: { tone: "error" | "ok"; children: ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={`rounded-chip border-pop border-outline px-3 py-2 font-semibold text-on-pink ${
        tone === "error" ? "bg-semaphore-red" : "bg-semaphore-green"
      }`}
    >
      {children}
    </p>
  );
}

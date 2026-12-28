import { useState } from "react";

/** Foto de la persona en un círculo. Sin foto, o si no se puede cargar, muestra las iniciales. Es decorativa: el nombre va al lado. */
export function Avatar({ url, name, size, className = "" }: { url: string | null; name: string; size: number; className?: string }) {
  // Se guarda cuál falló, y no un sí/no: al cambiar la foto se vuelve a intentar
  const [failed, setFailed] = useState<string | null>(null);
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => [...word][0]?.toUpperCase())
    .join("");

  return (
    <span
      aria-hidden="true"
      style={{ width: size, height: size, fontSize: size * 0.38 }}
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-pink font-display font-extrabold leading-none text-on-pink ${className}`}
    >
      {url && url !== failed ? (
        <img src={url} alt="" width={size} height={size} referrerPolicy="no-referrer" onError={() => setFailed(url)} className="h-full w-full object-cover" />
      ) : (
        initials
      )}
    </span>
  );
}

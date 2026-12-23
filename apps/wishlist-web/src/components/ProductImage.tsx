import { useState } from "react";
import { API_BASE_URL } from "@finwish/account";

/** Las fotos guardadas en el servidor vienen como ruta (`/api/v1/products/…/image`): se completan con el origen del API. */
function resolveSrc(src: string): string {
  try {
    return new URL(src, API_BASE_URL).toString();
  } catch {
    return src;
  }
}

/**
 * Foto de producto. Las fotos de tienda son de proporciones muy distintas y casi siempre con
 * fondo blanco, así que van COMPLETAS (object-contain) sobre un tile blanco, sin recortar.
 * - referrerPolicy="no-referrer": varias tiendas bloquean la imagen si la pide otra página.
 * - Si la imagen no carga, se muestra un ícono en lugar del recuadro roto.
 */
export function ProductImage({ src, className = "" }: { src: string | null; className?: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const showImage = src !== null && src !== failedSrc;

  return (
    <div
      className={`flex shrink-0 items-center justify-center overflow-hidden border-pop border-outline ${
        showImage ? "bg-white" : "bg-track text-brand-purple"
      } ${className}`}
    >
      {showImage ? (
        <img
          src={resolveSrc(src)}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailedSrc(src)}
          className="h-full w-full object-contain p-1.5"
        />
      ) : (
        <svg
          width="32"
          height="32"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M6 7h12l1 13H5zM9 7a3 3 0 0 1 6 0" />
        </svg>
      )}
    </div>
  );
}

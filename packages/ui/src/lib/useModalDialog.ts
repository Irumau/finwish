import { useEffect, useRef } from "react";

/** Abre un <dialog> nativo como modal al montarse y frena el scroll de la página mientras está. Base de Sheet y ConfirmDialog. */
export function useModalDialog() {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    // En desarrollo React monta dos veces: showModal() sobre un <dialog> ya abierto da error.
    if (!el.open) el.showModal();
    // El <dialog> no bloquea el scroll de la página de atrás: se hace a mano.
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // Al desmontarse, el navegador saca solo del DOM al <dialog>; llamar a close() dispararía `onClose` otra vez.
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  return dialog;
}

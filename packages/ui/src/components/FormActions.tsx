import { Button } from "./Button";

/**
 * Pie de los formularios de una hoja: "Cancelar" a la izquierda y la acción a la derecha, en dos mitades iguales.
 * A 320 px cada mitad deja ~96 px para el texto: usar etiquetas de una o dos palabras cortas ("Guardar", "Crear meta").
 */
export function FormActions({
  submit,
  busyLabel = "Guardando…",
  busy,
  onCancel,
}: {
  submit: string;
  busyLabel?: string;
  busy: boolean;
  onCancel: () => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-3">
      <Button variant="plain" disabled={busy} onClick={onCancel}>
        Cancelar
      </Button>
      <Button type="submit" disabled={busy}>
        {busy ? busyLabel : submit}
      </Button>
    </div>
  );
}

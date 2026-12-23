/**
 * Primer mensaje de cada campo a partir de un error de Zod, en palabras de la app (los de Zod vienen en inglés).
 * `messageFor` recibe el nombre del campo.
 */
export function fieldErrors(
  error: { issues: ReadonlyArray<{ path: ReadonlyArray<PropertyKey> }> },
  messageFor: (field: string) => string,
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const issue of error.issues) {
    const field = String(issue.path[0]);
    errors[field] ??= messageFor(field);
  }
  return errors;
}

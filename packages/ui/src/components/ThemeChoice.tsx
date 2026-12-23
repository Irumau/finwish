import { setTheme, useTheme, type Theme } from "../lib/theme";
import { SegmentedChoice } from "./Segmented";

const OPTIONS: ReadonlyArray<{ value: Theme; label: string }> = [
  { value: "system", label: "Automático" },
  { value: "light", label: "Claro" },
  { value: "dark", label: "Oscuro" },
];

/** Tema de la app. "Automático" sigue al del dispositivo. */
export function ThemeChoice() {
  return <SegmentedChoice legend="Tema" name="theme" value={useTheme()} onChange={setTheme} options={OPTIONS} />;
}

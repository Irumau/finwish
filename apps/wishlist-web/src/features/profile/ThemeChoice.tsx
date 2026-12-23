import { SegmentedChoice } from "../../components/ui";
import { useTheme } from "../../store/theme";

const OPTIONS = [
  { value: "system", label: "Automático" },
  { value: "light", label: "Claro" },
  { value: "dark", label: "Oscuro" },
] as const;

/** Tema de la app. "Automático" sigue al del dispositivo. */
export function ThemeChoice() {
  const theme = useTheme((s) => s.theme);
  const setTheme = useTheme((s) => s.setTheme);
  return <SegmentedChoice legend="Tema" name="theme" value={theme} onChange={setTheme} options={OPTIONS} />;
}

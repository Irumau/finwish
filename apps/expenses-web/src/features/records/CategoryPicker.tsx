import { useState } from "react";
import type { RecordView } from "@finwish/shared-types";
import { PlusIcon, TextInput } from "@finwish/ui";
import { CategoryIcon, categoryLabel, PRESETS } from "./categories";
import { useUsedCategories } from "./hooks";

const VISIBLE = 8;
const chip =
  "inline-flex min-h-touch max-w-full cursor-pointer items-center gap-1.5 rounded-button border-pop px-3 text-sm font-bold has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-brand-purple";

/**
 * Categorías para elegir de un toque: primero las que la persona más usa y después las de siempre. Las demás quedan
 * detrás de "Más", junto con la opción de escribir una propia. Al editar arranca plegado: solo la elegida y "Cambiar".
 */
export function CategoryPicker({
  type,
  value,
  onChange,
  invalid,
}: {
  type: RecordView["type"];
  value: string;
  onChange: (category: string) => void;
  invalid: boolean;
}) {
  const used = useUsedCategories();
  const [expanded, setExpanded] = useState(false);
  const [folded, setFolded] = useState(value !== "");
  const [writing, setWriting] = useState(false);

  const mine = (used.data?.categories ?? []).filter((c) => c.type === type).map((c) => c.category);
  const all = [...new Set([...mine, ...PRESETS[type]])];
  const visible = folded ? [value] : expanded ? all : all.slice(0, VISIBLE);
  // La elegida siempre se ve, aunque no esté entre las primeras (por ejemplo, al editar)
  const options = value && !writing && !visible.includes(value) ? [...visible, value] : visible;

  return (
    <fieldset className="min-w-0" aria-describedby={invalid ? "record-category-error" : undefined}>
      <legend className="mb-1.5 font-semibold text-ink">Categoría</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((category) => {
          const active = !writing && category === value;
          return (
            <label key={category} className={`${chip} ${active ? "border-outline bg-brand-pink text-on-pink" : "border-outline bg-surface text-ink"}`}>
              <input
                type="radio"
                name="record-category"
                value={category}
                checked={active}
                onChange={() => {
                  setWriting(false);
                  onChange(category);
                }}
                className="sr-only"
              />
              <CategoryIcon category={category} size={18} />
              <span className="truncate">{categoryLabel(category)}</span>
            </label>
          );
        })}
        {folded ? (
          <button type="button" className={`${chip} border-dashed border-outline text-brand-link`} onClick={() => setFolded(false)}>
            Cambiar
          </button>
        ) : expanded ? (
          writing ? null : (
            <button
              type="button"
              className={`${chip} border-dashed border-outline text-brand-link`}
              onClick={() => {
                setWriting(true);
                onChange("");
              }}
            >
              <PlusIcon size={18} />
              Otra
            </button>
          )
        ) : (
          <button type="button" className={`${chip} border-dashed border-outline text-brand-link`} onClick={() => setExpanded(true)}>
            Más
          </button>
        )}
      </div>
      {writing ? (
        <TextInput
          autoFocus
          aria-label="Nombre de la categoría"
          placeholder="Nombre de la categoría"
          maxLength={50}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="mt-2"
        />
      ) : null}
    </fieldset>
  );
}

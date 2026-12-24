import { useState, type FormEvent } from "react";
import { groupOf, type BudgetSettings, type SpendingGroup } from "@finwish/shared-types";
import { errorMessage } from "@finwish/api-client";
import { ErrorText, FormActions, Sheet } from "@finwish/ui";
import { CategoryIcon, categoryLabel, PRESETS } from "../records/categories";
import { useUsedCategories } from "../records/hooks";
import { useUpdateBudgetSettings } from "./hooks";

const STEP = 5;
const GROUPS: { group: SpendingGroup; title: string; other: string }[] = [
  { group: "NEED", title: "Necesidades", other: "gustos" },
  { group: "WANT", title: "Gustos", other: "necesidades" },
];

/** Ajusta el reparto del modo Guía: los porcentajes y qué categoría va en cada parte. */
export function GuideEditor({ settings, onClose }: { settings: BudgetSettings; onClose: () => void }) {
  const [needs, setNeeds] = useState(settings.needsPercent);
  const [wants, setWants] = useState(settings.wantsPercent);
  const [groups, setGroups] = useState(settings.groups);
  const used = useUsedCategories();
  const update = useUpdateBudgetSettings();

  const mine = (used.data?.categories ?? []).filter((c) => c.type === "EXPENSE").map((c) => c.category);
  const categories = [...new Set([...PRESETS.EXPENSE, ...mine])];

  function move(category: string, to: SpendingGroup) {
    const { [category]: _previous, ...rest } = groups;
    // Se guarda solo lo que difiere del reparto de siempre
    setGroups(groupOf(category, {}) === to ? rest : { ...rest, [category]: to });
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    update.mutate({ needsPercent: needs, wantsPercent: wants, groups }, { onSuccess: onClose });
  }

  return (
    <Sheet title="Ajustar el reparto" subtitle="El resto queda para tu ahorro." onClose={onClose}>
      <form onSubmit={onSubmit} className="flex flex-col gap-5">
        <div className="flex flex-col gap-2">
          <PercentSlider
            id="needs-percent"
            label="Necesidades"
            value={needs}
            max={100}
            onChange={(next) => {
              setNeeds(next);
              // Si no entra, se achican los gustos
              setWants(Math.min(wants, 100 - next));
            }}
          />
          <PercentSlider id="wants-percent" label="Gustos" value={wants} max={100 - needs} onChange={setWants} />
          <p role="status" className="flex items-baseline justify-between rounded-button border-pop border-outline bg-track px-3 py-2.5 font-bold text-ink">
            Ahorro <span className="font-display text-xl font-extrabold tabular-nums">{100 - needs - wants} %</span>
          </p>
        </div>

        <div className="flex flex-col gap-4">
          <p className="text-sm text-muted">Tocá una categoría para pasarla a la otra parte.</p>
          {GROUPS.map(({ group, title, other }) => (
            <section key={group} aria-labelledby={`group-${group}`}>
              <h3 id={`group-${group}`} className="mb-1.5 font-semibold text-ink">
                {title}
              </h3>
              <div className="flex flex-wrap gap-2">
                {categories
                  .filter((category) => groupOf(category, groups) === group)
                  .map((category) => (
                    <button
                      key={category}
                      type="button"
                      aria-label={`Pasar ${categoryLabel(category)} a ${other}`}
                      onClick={() => move(category, group === "NEED" ? "WANT" : "NEED")}
                      className={`inline-flex min-h-touch max-w-full items-center gap-1.5 rounded-button border-pop border-outline px-3 text-sm font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-purple ${group === "NEED" ? "bg-track text-ink" : "bg-surface text-ink"}`}
                    >
                      <CategoryIcon category={category} size={18} />
                      <span className="truncate">{categoryLabel(category)}</span>
                    </button>
                  ))}
              </div>
            </section>
          ))}
        </div>

        {update.error ? <ErrorText>{errorMessage(update.error, "No se pudo guardar.")}</ErrorText> : null}
        <FormActions submit="Guardar" busy={update.isPending} onCancel={onClose} />
      </form>
    </Sheet>
  );
}

function PercentSlider({
  id,
  label,
  value,
  max,
  onChange,
}: {
  id: string;
  label: string;
  value: number;
  max: number;
  onChange: (value: number) => void;
}) {
  return (
    <div>
      <label htmlFor={id} className="flex items-baseline justify-between font-bold text-ink">
        {label} <span className="font-display text-xl font-extrabold tabular-nums">{value} %</span>
      </label>
      {/* La escala es siempre 0–100, para que las dos barras se comparen; pasarse del máximo no tiene efecto */}
      <input
        id={id}
        type="range"
        min={0}
        max={100}
        step={STEP}
        value={value}
        aria-valuetext={`${value} %`}
        onChange={(e) => onChange(Math.min(max, Number(e.target.value)))}
        className="h-11 w-full cursor-pointer accent-brand-purple"
      />
    </div>
  );
}

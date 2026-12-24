import { goalForecast, type SavingsGoalView } from "@finwish/shared-types";
import { appHref } from "@finwish/account";
import { Chip, formatMoney, SegmentedProgress } from "@finwish/ui";
import { goalPercent } from "./goals";
import { EmptySection, Section, sectionCard } from "./Section";

/** Nombre, avance y cuánto falta. Se usa en Inicio y al sumar un gasto evitado. */
export function GoalProgress({ goal, currency }: { goal: SavingsGoalView; currency: string }) {
  const percent = goalPercent(goal);
  const forecast = goalForecast(goal, (amount) => formatMoney(amount, currency));
  return (
    <>
      <div className="flex items-start justify-between gap-2">
        <h3 className="line-clamp-2 min-w-0 break-words font-display text-[17px] font-extrabold leading-tight text-ink">{goal.name}</h3>
        {goal.reached ? (
          <Chip tone="green" className="shrink-0">
            ¡Alcanzada!
          </Chip>
        ) : percent >= 70 ? (
          <Chip tone="yellow" className="shrink-0">
            Falta poco
          </Chip>
        ) : null}
      </div>
      <SegmentedProgress percent={percent} label={`Ahorro de ${goal.name}`} />
      <p className="text-[13px] font-semibold text-muted">
        {formatMoney(goal.saved, currency)} de {formatMoney(goal.targetAmount, currency)}
        {goal.reached ? "" : `. ${percent >= 70 ? "¡Solo te faltan" : "Te faltan"} ${formatMoney(goal.remaining, currency)}${percent >= 70 ? "!" : ""}`}
      </p>
      {forecast.text ? <p className="text-sm font-bold text-ink">{forecast.text}</p> : null}
    </>
  );
}

/** La meta más cerca de cumplirse. Sin metas, cuenta dónde se crean. */
export function NearestGoalCard({ goal, currency }: { goal: SavingsGoalView | undefined; currency: string }) {
  if (!goal) {
    return (
      <EmptySection title="Ponele una meta a tu ahorro" action={{ to: appHref("wishlist"), label: "Ir a mi Wishlist" }}>
        Elegí algo que quieras comprar, creale una meta y acá vas a ver cuánto te falta.
      </EmptySection>
    );
  }
  return (
    <Section title="Tu meta más cercana" link={{ to: appHref("wishlist"), label: "Wishlist" }}>
      <div className={`flex flex-col gap-2.5 ${sectionCard}`}>
        <GoalProgress goal={goal} currency={currency} />
      </div>
    </Section>
  );
}

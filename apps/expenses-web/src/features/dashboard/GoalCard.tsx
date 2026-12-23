import type { SavingsGoalView } from "@finwish/shared-types";
import { APP_URLS } from "@finwish/account";
import { Chip, formatMoney, SegmentedProgress } from "@finwish/ui";
import { goalPercent } from "./goals";

const card = "flex flex-col gap-2.5 rounded-card border-pop border-outline bg-surface p-3.5 shadow-pop";
const link = "-my-2 inline-flex min-h-touch items-center self-start text-sm font-bold text-brand-link";

/** Nombre, avance y cuánto falta. Se usa en Inicio y al sumar un gasto evitado. */
export function GoalProgress({ goal, currency }: { goal: SavingsGoalView; currency: string }) {
  const percent = goalPercent(goal);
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
    </>
  );
}

/** La meta más cerca de cumplirse. Sin metas, cuenta dónde se crean. */
export function NearestGoalCard({ goal, currency }: { goal: SavingsGoalView | undefined; currency: string }) {
  return (
    <section aria-label="Tu meta más cercana" className={card}>
      {goal ? (
        <GoalProgress goal={goal} currency={currency} />
      ) : (
        <>
          <h3 className="font-display text-[17px] font-extrabold leading-tight text-ink">Ponele una meta a tu ahorro</h3>
          <p className="text-sm text-muted">Creala en un deseo de tu Wishlist y acá vas a ver cuánto te falta.</p>
        </>
      )}
      <a href={APP_URLS.wishlist} className={link}>
        {goal ? "Ver en Wishlist" : "Ir a Wishlist"}
      </a>
    </section>
  );
}

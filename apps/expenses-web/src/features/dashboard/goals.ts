import type { SavingsGoalView } from "@finwish/shared-types";

/** Avance de 0 a 100, redondeado para abajo: 100 es solo con la meta alcanzada. */
export const goalPercent = (goal: SavingsGoalView) =>
  Math.min(100, Math.floor((Number(goal.saved) / Number(goal.targetAmount)) * 100));

/** Metas en curso, de la más cerca de cumplirse a la más lejana. Las ya alcanzadas van al final. */
export function byCloseness(goals: SavingsGoalView[]): SavingsGoalView[] {
  const progress = (goal: SavingsGoalView) => Number(goal.saved) / Number(goal.targetAmount);
  return goals
    .filter((goal) => goal.status === "ACTIVE")
    .sort((a, b) => Number(a.reached) - Number(b.reached) || progress(b) - progress(a));
}

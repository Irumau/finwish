import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateContributionInput, CreateSavingsGoalInput, UpdateSavingsGoalInput } from "@finwish/shared-types";
import { api } from "../../services/api";
import { itemsKey } from "./hooks";

const contributionsKey = (goalId: string) => ["wishlist", "goal", goalId, "contributions"] as const;

/** Cualquier cambio en una meta cambia el progreso y el semáforo: se vuelve a pedir la lista. */
function useRefreshItems() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: itemsKey });
}

/**
 * Crea la meta y la vincula al ítem. Son dos pedidos al API: si el segundo falla, se borra la meta
 * recién creada para no dejar una meta huérfana que el usuario no ve en ningún lado.
 */
export function useCreateGoalForItem() {
  const refresh = useRefreshItems();
  return useMutation({
    mutationFn: async (vars: { itemId: string; input: CreateSavingsGoalInput }) => {
      const { goal } = await api.goals.create(vars.input);
      try {
        await api.wishlist.update(vars.itemId, { savingsGoalId: goal.id });
      } catch (error) {
        await api.goals.remove(goal.id).catch(() => undefined);
        throw error;
      }
    },
    onSuccess: refresh,
  });
}

export function useUpdateGoal() {
  const refresh = useRefreshItems();
  return useMutation({
    mutationFn: (vars: { goalId: string; input: UpdateSavingsGoalInput }) => api.goals.update(vars.goalId, vars.input),
    onSuccess: refresh,
  });
}

export function useRemoveGoal() {
  const refresh = useRefreshItems();
  return useMutation({
    mutationFn: (goalId: string) => api.goals.remove(goalId),
    onSuccess: refresh,
  });
}

export function useAddContribution() {
  const refresh = useRefreshItems();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { goalId: string; input: CreateContributionInput }) =>
      api.goals.addContribution(vars.goalId, vars.input),
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: contributionsKey(vars.goalId) });
      return refresh();
    },
  });
}

/** Lista de aportes de una meta; solo se pide cuando el panel está abierto. */
export function useContributions(goalId: string, enabled: boolean) {
  return useQuery({
    queryKey: contributionsKey(goalId),
    queryFn: () => api.goals.contributions(goalId),
    enabled,
  });
}

export function useRemoveContribution() {
  const refresh = useRefreshItems();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { goalId: string; contributionId: string }) =>
      api.goals.removeContribution(vars.goalId, vars.contributionId),
    onSuccess: (_data, vars) => {
      void queryClient.invalidateQueries({ queryKey: contributionsKey(vars.goalId) });
      return refresh();
    },
  });
}

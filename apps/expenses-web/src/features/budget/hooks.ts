import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { BudgetSettings, CreateBudgetInput, UpdateBudgetInput, UpdateBudgetSettingsInput } from "@finwish/shared-types";
import { api } from "@finwish/account";
import { financeKey } from "../records/hooks";

// Debajo de `financeKey`: anotar un movimiento también actualiza lo gastado de cada tope
const settingsKey = [...financeKey, "budget-settings"] as const;
const capsKey = [...financeKey, "budgets"] as const;

export function useBudgetSettings() {
  return useQuery({ queryKey: settingsKey, queryFn: () => api.finance.budgetSettings() });
}

/** El cambio se ve al instante y se deshace si el servidor lo rechaza. */
export function useUpdateBudgetSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: UpdateBudgetSettingsInput) => api.finance.updateBudgetSettings(input),
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: settingsKey });
      const previous = queryClient.getQueryData<BudgetSettings>(settingsKey);
      if (previous) queryClient.setQueryData<BudgetSettings>(settingsKey, { ...previous, ...input });
      return { previous };
    },
    onSuccess: (settings) => queryClient.setQueryData(settingsKey, settings),
    onError: (_error, _input, context) => queryClient.setQueryData(settingsKey, context?.previous),
  });
}

/** Topes de este mes. Solo se piden en el modo Detallado. */
export function useCaps(enabled = true) {
  return useQuery({ queryKey: capsKey, queryFn: () => api.finance.budgets(), enabled });
}

export function useSaveCap() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { id: null; input: Omit<CreateBudgetInput, "timeZone"> } | { id: string; input: UpdateBudgetInput }) =>
      vars.id === null ? api.finance.createBudget(vars.input) : api.finance.updateBudget(vars.id, vars.input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: capsKey }),
  });
}

export function useRemoveCap() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => api.finance.removeBudget(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: capsKey }),
  });
}

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateContributionInput } from "@finwish/shared-types";
import { api } from "@finwish/account";
import { financeKey } from "../records/hooks";
import { byCloseness } from "./goals";

const goalsKey = ["goals"] as const;

/** Metas en curso, primero la que está más cerca de cumplirse. */
export function useActiveGoals() {
  return useQuery({ queryKey: goalsKey, queryFn: () => api.goals.list(), select: (data) => byCloseness(data.goals) });
}

/** Un gasto evitado es un aporte a una meta: cambia la meta, el disponible y la racha. */
export function useAvoidExpense() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (vars: { goalId: string; input: CreateContributionInput }) => api.goals.addContribution(vars.goalId, vars.input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: goalsKey });
      void queryClient.invalidateQueries({ queryKey: financeKey });
    },
  });
}

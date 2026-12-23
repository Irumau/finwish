import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { CreateRecordInput, CreateRecurringInput, RecordView, UpdateRecordInput, UpdateRecurringInput } from "@finwish/shared-types";
import { api } from "@finwish/account";
import { monthRange, today } from "./dates";

const PAGE_SIZE = 50;
/** Todo lo de movimientos cuelga de esta clave: cualquier cambio vuelve a pedir listas, totales y categorías. */
export const financeKey = ["finance"] as const;

/** Movimientos de un mes, de a páginas. */
export function useMonthRecords(month: string, type?: RecordView["type"]) {
  return useInfiniteQuery({
    queryKey: [...financeKey, "records", month, type ?? "all"],
    queryFn: ({ pageParam }) =>
      api.finance.records({ ...monthRange(month), ...(type ? { type } : {}), limit: PAGE_SIZE, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last) => (last.offset + last.items.length < last.total ? last.offset + last.items.length : undefined),
  });
}

export function useTodayRecords() {
  const day = today();
  return useQuery({
    queryKey: [...financeKey, "records", "day", day],
    queryFn: () => api.finance.records({ from: day, to: day, limit: PAGE_SIZE }),
  });
}

export function useMonthSummary(month: string) {
  return useQuery({ queryKey: [...financeKey, "summary", month], queryFn: () => api.finance.summary(monthRange(month)) });
}

/** Totales de hoy. */
export function useTodaySummary() {
  const day = today();
  return useQuery({ queryKey: [...financeKey, "summary", "day", day], queryFn: () => api.finance.summary({ from: day, to: day }) });
}

/** Días seguidos anotando. La clave lleva el día para que a medianoche se vuelva a pedir. */
export function useStreak() {
  return useQuery({ queryKey: [...financeKey, "streak", today()], queryFn: () => api.finance.streak() });
}

export function useUsedCategories() {
  return useQuery({ queryKey: [...financeKey, "categories"], queryFn: () => api.finance.categories(), staleTime: 5 * 60_000 });
}

function useRefreshFinance() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: financeKey });
}

export function useSaveRecord() {
  const refresh = useRefreshFinance();
  return useMutation({
    mutationFn: (vars: { id: null; input: CreateRecordInput } | { id: string; input: UpdateRecordInput }) =>
      vars.id === null ? api.finance.create(vars.input) : api.finance.update(vars.id, vars.input),
    onSuccess: refresh,
  });
}

export function useRemoveRecord() {
  const refresh = useRefreshFinance();
  return useMutation({ mutationFn: (id: string) => api.finance.remove(id), onSuccess: refresh });
}

/** Movimientos que se repiten, por próxima fecha. */
export function useRecurring() {
  return useQuery({ queryKey: [...financeKey, "recurring"], queryFn: () => api.finance.recurring() });
}

export function useCreateRecurring() {
  const refresh = useRefreshFinance();
  return useMutation({
    mutationFn: (input: Omit<CreateRecurringInput, "timeZone">) => api.finance.createRecurring(input),
    onSuccess: refresh,
  });
}

export function useUpdateRecurring() {
  const refresh = useRefreshFinance();
  return useMutation({
    mutationFn: (vars: { id: string; input: UpdateRecurringInput }) => api.finance.updateRecurring(vars.id, vars.input),
    onSuccess: refresh,
  });
}

export function useRemoveRecurring() {
  const refresh = useRefreshFinance();
  return useMutation({ mutationFn: (id: string) => api.finance.removeRecurring(id), onSuccess: refresh });
}

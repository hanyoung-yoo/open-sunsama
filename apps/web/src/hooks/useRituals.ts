import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  SaveDailyPlanInput,
  SaveDailyWrapInput,
  SaveWeeklyReviewInput,
} from "@open-sunsama/types";
import { getApi } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { ritualKeys } from "@/lib/query-keys";
import { toast } from "@/hooks/use-toast";

const onError = (error: Error) =>
  toast({ title: "Couldn't save", description: error.message, variant: "destructive" });

export function useDailyPlan(date: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ritualKeys.dailyPlan(date),
    queryFn: () => getApi().rituals.dailyPlans.get(date),
    enabled: !!user,
  });
}

export function useSaveDailyPlan(date: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveDailyPlanInput) => getApi().rituals.dailyPlans.save(date, input),
    onSuccess: (row) => qc.setQueryData(ritualKeys.dailyPlan(date), row),
    onError,
  });
}

export function useDailyWrap(date: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ritualKeys.dailyWrap(date),
    queryFn: () => getApi().rituals.dailyWraps.get(date),
    enabled: !!user,
  });
}

export function useDailyWraps(limit = 60) {
  const { user } = useAuth();
  return useQuery({
    queryKey: [...ritualKeys.dailyWraps(), limit],
    queryFn: () => getApi().rituals.dailyWraps.list({ limit }),
    enabled: !!user,
  });
}

export function useSaveDailyWrap(date: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveDailyWrapInput) => getApi().rituals.dailyWraps.save(date, input),
    onSuccess: (row) => {
      qc.setQueryData(ritualKeys.dailyWrap(date), row);
      qc.invalidateQueries({ queryKey: ritualKeys.dailyWraps() });
    },
    onError,
  });
}

export function useWeeklyReview(weekStart: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ritualKeys.weeklyReview(weekStart),
    queryFn: () => getApi().rituals.weeklyReviews.get(weekStart),
    enabled: !!user,
  });
}

export function useSaveWeeklyReview(weekStart: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: SaveWeeklyReviewInput) =>
      getApi().rituals.weeklyReviews.save(weekStart, input),
    onSuccess: (row) => qc.setQueryData(ritualKeys.weeklyReview(weekStart), row),
    onError,
  });
}

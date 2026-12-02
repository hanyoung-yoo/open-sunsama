import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type {
  Channel,
  CreateChannelInput,
  UpdateChannelInput,
} from "@open-sunsama/types";
import { getApi } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { channelKeys } from "@/lib/query-keys";
import { toast } from "@/hooks/use-toast";

/** Active (non-archived) channels, creating the default channel on first use. */
export function useChannels(options: { includeArchived?: boolean } = {}) {
  const { user } = useAuth();
  const includeArchived = options.includeArchived ?? false;
  return useQuery({
    queryKey: channelKeys.list(includeArchived),
    queryFn: () => getApi().channels.list({ includeArchived }),
    enabled: !!user,
    staleTime: 5 * 60_000,
  });
}

/** id → channel lookup over every channel, archived ones included. */
export function useChannelMap(): Map<string, Channel> {
  const { data } = useChannels({ includeArchived: true });
  return React.useMemo(
    () => new Map((data ?? []).map((c) => [c.id, c])),
    [data]
  );
}

const PALETTE = [
  "#6366F1",
  "#EF4444",
  "#F59E0B",
  "#10B981",
  "#06B6D4",
  "#8B5CF6",
  "#EC4899",
  "#64748B",
];
export const CHANNEL_COLORS = PALETTE;

/** A color for the next new channel: the first palette color not yet used. */
export function nextChannelColor(channels: Channel[] | undefined): string {
  const used = new Set((channels ?? []).map((c) => c.color.toUpperCase()));
  return PALETTE.find((c) => !used.has(c)) ?? PALETTE[channels?.length ?? 0 % PALETTE.length]!;
}

function useInvalidateChannels() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: channelKeys.all });
}

export function useCreateChannel() {
  const invalidate = useInvalidateChannels();
  return useMutation({
    mutationFn: (input: CreateChannelInput) => getApi().channels.create(input),
    onSuccess: invalidate,
    onError: (error: Error) =>
      toast({ title: "Couldn't create channel", description: error.message, variant: "destructive" }),
  });
}

export function useUpdateChannel() {
  const invalidate = useInvalidateChannels();
  return useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateChannelInput }) =>
      getApi().channels.update(id, data),
    onSuccess: invalidate,
    onError: (error: Error) =>
      toast({ title: "Couldn't update channel", description: error.message, variant: "destructive" }),
  });
}

export function useDeleteChannel() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => getApi().channels.delete(id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: channelKeys.all });
      // Tasks that pointed at it lost their channel.
      qc.invalidateQueries({ queryKey: ["tasks"] });
    },
    onError: (error: Error) =>
      toast({ title: "Couldn't delete channel", description: error.message, variant: "destructive" }),
  });
}

export function useReorderChannels() {
  const invalidate = useInvalidateChannels();
  return useMutation({
    mutationFn: (ids: string[]) => getApi().channels.reorder(ids),
    onSuccess: invalidate,
  });
}

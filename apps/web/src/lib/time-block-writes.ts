import type { CreateTimeBlockInput, TimeBlock, UpdateTimeBlockInput } from "@open-sunsama/types";
import { getApi } from "@/lib/api";
import { type MirrorBlock, mirrorDelete, mirrorSync } from "@/lib/calendar-mirror";

/**
 * Time block writes plus their calendar mirror. The block always saves first;
 * the event write runs in the background and never fails the mutation.
 */
export async function createTimeBlockWithMirror(data: CreateTimeBlockInput): Promise<TimeBlock> {
  const created = await getApi().timeBlocks.create(data);
  // The timebox is also written as an event to its channel's calendar, or the default from settings.
  if (!created.externalEventId) void mirrorSync(created as MirrorBlock);
  return created;
}

export async function updateTimeBlockWithMirror(id: string, data: UpdateTimeBlockInput): Promise<TimeBlock> {
  const updated = await getApi().timeBlocks.update(id, data);
  void mirrorSync(updated as MirrorBlock);
  return updated;
}

export async function deleteTimeBlockWithMirror(id: string): Promise<string> {
  const api = getApi();
  const existing = await api.timeBlocks.get(id).catch((err: unknown) => {
    console.warn("[calendar-mirror] could not read block before delete", err);
    return null;
  });
  await api.timeBlocks.delete(id);
  void mirrorDelete(existing?.externalEventId);
  return id;
}

import type { Channel, CalendarEvent } from "@open-sunsama/types";

/** Anything with a channelId task attached, like a time block with its task. */
interface BlockLike {
  color: string | null;
  task?: { channelId?: string | null } | null;
}

/**
 * A time block takes its task's channel color; blocks without a channeled
 * task keep their own color.
 */
export function withChannelBlockColors<T extends BlockLike>(
  blocks: T[],
  channels: Map<string, Channel>
): T[] {
  if (channels.size === 0) return blocks;
  let changed = false;
  const out = blocks.map((block) => {
    const channel = block.task?.channelId
      ? channels.get(block.task.channelId)
      : undefined;
    if (!channel || block.color === channel.color) return block;
    changed = true;
    return { ...block, color: channel.color };
  });
  return changed ? out : blocks;
}

/**
 * Events from a calendar that has a default channel show in the channel's
 * color.
 */
export function withChannelEventColors(
  events: CalendarEvent[],
  channels: Map<string, Channel>
): CalendarEvent[] {
  if (channels.size === 0) return events;
  let changed = false;
  const out = events.map((event) => {
    const channel = event.calendar?.defaultChannelId
      ? channels.get(event.calendar.defaultChannelId)
      : undefined;
    if (!channel || !event.calendar || event.calendar.color === channel.color)
      return event;
    changed = true;
    return { ...event, calendar: { ...event.calendar, color: channel.color } };
  });
  return changed ? out : events;
}

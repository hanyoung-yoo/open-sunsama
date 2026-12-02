import * as React from "react";
import { Check, Plus } from "lucide-react";
import type { Channel } from "@open-sunsama/types";
import { cn } from "@/lib/utils";
import {
  nextChannelColor,
  useChannels,
  useCreateChannel,
} from "@/hooks/useChannels";

interface ChannelPickerProps {
  value: string | null | undefined;
  onChange: (channelId: string | null) => void;
  onClose?: () => void;
}

/** Channel list with search and "create #name" for picking a task's channel. */
export function ChannelPicker({ value, onChange, onClose }: ChannelPickerProps) {
  const { data: channels = [] } = useChannels();
  const createChannel = useCreateChannel();
  const [query, setQuery] = React.useState("");
  const q = query.trim().replace(/^#/, "");
  const matches = channels.filter((c) =>
    c.name.toLowerCase().includes(q.toLowerCase())
  );
  const canCreate =
    q.length > 0 && !channels.some((c) => c.name.toLowerCase() === q.toLowerCase());

  const pick = (id: string | null) => {
    onChange(id);
    onClose?.();
  };

  const create = async () => {
    const channel = await createChannel.mutateAsync({
      name: q,
      color: nextChannelColor(channels),
    });
    pick(channel.id);
  };

  return (
    <div className="w-56 p-1" onClick={(e) => e.stopPropagation()}>
      <input
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          if (matches[0]) pick(matches[0].id);
          else if (canCreate) void create();
        }}
        placeholder="Search or create channel…"
        aria-label="Search channels"
        className="mb-1 h-8 w-full rounded bg-muted/40 px-2 text-sm outline-hidden placeholder:text-muted-foreground/60"
      />
      <ul className="max-h-60 overflow-y-auto">
        {matches.map((c) => (
          <li key={c.id}>
            <ChannelRow channel={c} selected={c.id === value} onClick={() => pick(c.id)} />
          </li>
        ))}
        {canCreate && (
          <li>
            <button
              type="button"
              onClick={() => void create()}
              className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-accent"
            >
              <Plus className="h-3.5 w-3.5 text-muted-foreground" />
              Create <span className="font-medium">#{q}</span>
            </button>
          </li>
        )}
        {value && !q && (
          <li>
            <button
              type="button"
              onClick={() => pick(null)}
              className="w-full rounded px-2 py-1.5 text-left text-sm text-muted-foreground hover:bg-accent"
            >
              No channel
            </button>
          </li>
        )}
      </ul>
    </div>
  );
}

function ChannelRow({
  channel,
  selected,
  onClick,
  active,
}: {
  channel: Channel;
  selected?: boolean;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-accent",
        active && "bg-accent"
      )}
    >
      <span
        className="h-2.5 w-2.5 shrink-0 rounded-full"
        style={{ backgroundColor: channel.color }}
      />
      <span className="min-w-0 flex-1 truncate">#{channel.name}</span>
      {selected && <Check className="h-3.5 w-3.5 text-primary" />}
    </button>
  );
}

export { ChannelRow };

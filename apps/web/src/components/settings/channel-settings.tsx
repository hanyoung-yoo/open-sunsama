import * as React from "react";
import { ArrowDown, ArrowUp, Archive, ArchiveRestore, Plus, Trash2 } from "lucide-react";
import type { Channel } from "@open-sunsama/types";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Input,
} from "@/components/ui";
import {
  CHANNEL_COLORS,
  nextChannelColor,
  useChannels,
  useCreateChannel,
  useDeleteChannel,
  useReorderChannels,
  useUpdateChannel,
} from "@/hooks/useChannels";
import { cn } from "@/lib/utils";

const DEFAULT_NAME = "일반";

/** Settings > Channels: add, rename, recolor, group, reorder and archive. */
export function ChannelSettings() {
  const { data: channels = [], isLoading } = useChannels({ includeArchived: true });
  const create = useCreateChannel();
  const reorder = useReorderChannels();
  const [name, setName] = React.useState("");

  const active = channels.filter((c) => !c.archived);
  const archived = channels.filter((c) => c.archived);

  const add = async () => {
    const trimmed = name.trim().replace(/^#/, "");
    if (!trimmed) return;
    await create.mutateAsync({ name: trimmed, color: nextChannelColor(channels) });
    setName("");
  };

  const move = (index: number, delta: number) => {
    const ids = active.map((c) => c.id);
    const target = index + delta;
    if (target < 0 || target >= ids.length) return;
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    reorder.mutate([...ids, ...archived.map((c) => c.id)]);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Channels</CardTitle>
        <CardDescription>
          Group tasks by area of life or work. A channel&apos;s color shows on cards and calendar blocks.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            void add();
          }}
        >
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="New channel name"
            aria-label="New channel name"
            maxLength={80}
          />
          <Button type="submit" disabled={!name.trim() || create.isPending}>
            <Plus className="mr-1 h-4 w-4" />
            Add
          </Button>
        </form>

        {isLoading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : (
          <ul className="divide-y divide-border/60 rounded-md border border-border/60">
            {active.map((c, i) => (
              <ChannelRowEditor
                key={c.id}
                channel={c}
                canUp={i > 0}
                canDown={i < active.length - 1}
                onMove={(d) => move(i, d)}
              />
            ))}
          </ul>
        )}

        {archived.length > 0 && (
          <div>
            <h4 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Archived
            </h4>
            <ul className="divide-y divide-border/60 rounded-md border border-border/60">
              {archived.map((c) => (
                <ChannelRowEditor key={c.id} channel={c} canUp={false} canDown={false} onMove={() => {}} />
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ChannelRowEditor({
  channel,
  canUp,
  canDown,
  onMove,
}: {
  channel: Channel;
  canUp: boolean;
  canDown: boolean;
  onMove: (delta: number) => void;
}) {
  const update = useUpdateChannel();
  const remove = useDeleteChannel();
  const isDefault = channel.name === DEFAULT_NAME;
  const [name, setName] = React.useState(channel.name);
  const [category, setCategory] = React.useState(channel.category ?? "");
  React.useEffect(() => {
    setName(channel.name);
    setCategory(channel.category ?? "");
  }, [channel.name, channel.category]);

  const save = (data: { name?: string; category?: string | null }) =>
    update.mutate({ id: channel.id, data });

  return (
    <li className={cn("flex flex-wrap items-center gap-2 px-3 py-2", channel.archived && "opacity-60")}>
      <div className="flex items-center gap-1" role="group" aria-label={`Color for ${channel.name}`}>
        {CHANNEL_COLORS.map((color) => (
          <button
            key={color}
            type="button"
            aria-label={color}
            aria-pressed={channel.color.toUpperCase() === color}
            onClick={() => update.mutate({ id: channel.id, data: { color } })}
            className={cn(
              "h-4 w-4 rounded-full ring-offset-1 ring-offset-background transition",
              channel.color.toUpperCase() === color ? "ring-2 ring-foreground/70" : "hover:ring-1 hover:ring-foreground/30"
            )}
            style={{ backgroundColor: color }}
          />
        ))}
      </div>
      <span className="text-muted-foreground">#</span>
      <Input
        value={name}
        disabled={isDefault}
        onChange={(e) => setName(e.target.value)}
        onBlur={() => name.trim() && name.trim() !== channel.name && save({ name: name.trim() })}
        aria-label={`Name of ${channel.name}`}
        className="h-8 min-w-[8rem] flex-1"
        maxLength={80}
      />
      <Input
        value={category}
        onChange={(e) => setCategory(e.target.value)}
        onBlur={() => category.trim() !== (channel.category ?? "") && save({ category: category.trim() || null })}
        placeholder="Category"
        aria-label={`Category of ${channel.name}`}
        className="h-8 w-32"
        maxLength={80}
      />
      {!channel.archived && (
        <>
          <Button variant="ghost" size="icon" className="h-8 w-8" disabled={!canUp} onClick={() => onMove(-1)} aria-label="Move up">
            <ArrowUp className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" className="h-8 w-8" disabled={!canDown} onClick={() => onMove(1)} aria-label="Move down">
            <ArrowDown className="h-4 w-4" />
          </Button>
        </>
      )}
      {!isDefault && (
        <>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            aria-label={channel.archived ? "Restore channel" : "Archive channel"}
            onClick={() => update.mutate({ id: channel.id, data: { archived: !channel.archived } })}
          >
            {channel.archived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-destructive"
            aria-label="Delete channel"
            onClick={() => {
              if (window.confirm(`Delete #${channel.name}? Its tasks keep existing without a channel.`)) {
                remove.mutate(channel.id);
              }
            }}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </>
      )}
    </li>
  );
}

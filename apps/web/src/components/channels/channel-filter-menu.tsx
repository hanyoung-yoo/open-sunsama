import { Filter } from "lucide-react";
import { Button } from "@/components/ui";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useChannels } from "@/hooks/useChannels";
import { useChannelFilter } from "@/lib/channel-filter";
import { cn } from "@/lib/utils";

/** Toolbar "Filter": pick several channels to narrow the board. */
export function ChannelFilterMenu() {
  const { data: channels = [] } = useChannels();
  const { selected, toggle, clear } = useChannelFilter();
  const active = selected.length > 0;

  // Channels are grouped by category, as in settings.
  const groups = new Map<string, typeof channels>();
  for (const c of channels) {
    const key = c.category ?? "";
    groups.set(key, [...(groups.get(key) ?? []), c]);
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          aria-label="Filter by channel"
          title="Filter by channel"
          className={cn(
            "relative h-7 gap-1 px-1.5 text-muted-foreground hover:text-foreground",
            active && "text-foreground"
          )}
        >
          <Filter className="h-4 w-4" />
          {active && (
            <span className="text-[11px] font-medium tabular-nums">{selected.length}</span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-56 p-1">
        <div className="flex items-center justify-between px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          Channels
          {active && (
            <button type="button" onClick={clear} className="font-normal normal-case hover:text-foreground">
              Clear
            </button>
          )}
        </div>
        {[...groups.entries()].map(([category, list]) => (
          <div key={category || "_"}>
            {category && (
              <div className="px-2 pt-1.5 text-[11px] text-muted-foreground/80">{category}</div>
            )}
            {list.map((c) => (
              <label
                key={c.id}
                className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-accent"
              >
                <input
                  type="checkbox"
                  checked={selected.includes(c.id)}
                  onChange={() => toggle(c.id)}
                  className="h-3.5 w-3.5"
                />
                <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: c.color }} />
                <span className="truncate">#{c.name}</span>
              </label>
            ))}
          </div>
        ))}
        <label className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm text-muted-foreground hover:bg-accent">
          <input
            type="checkbox"
            checked={selected.includes("none")}
            onChange={() => toggle("none")}
            className="h-3.5 w-3.5"
          />
          No channel
        </label>
      </PopoverContent>
    </Popover>
  );
}

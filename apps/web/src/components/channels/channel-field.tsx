import * as React from "react";
import { Hash } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useChannelMap } from "@/hooks/useChannels";
import { ChannelPicker } from "./channel-picker";

interface ChannelFieldProps {
  value: string | null | undefined;
  onChange: (channelId: string | null) => void;
  /** Classes for the trigger button, so each surface keeps its own look. */
  className?: string;
  /** Show the "Channel" label when nothing is chosen. */
  showLabel?: boolean;
  onCloseAutoFocus?: (e: Event) => void;
}

/** A button that shows the task's channel and opens the channel picker. */
export function ChannelField({
  value,
  onChange,
  className,
  showLabel = true,
  onCloseAutoFocus,
}: ChannelFieldProps) {
  const [open, setOpen] = React.useState(false);
  const channels = useChannelMap();
  const channel = value ? channels.get(value) : undefined;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={className}
          aria-label={channel ? `Channel: ${channel.name}` : "Set channel"}
        >
          {channel ? (
            <>
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: channel.color }} />
              <span className="max-w-[8rem] truncate text-foreground">#{channel.name}</span>
            </>
          ) : (
            <>
              <Hash className="h-3.5 w-3.5" />
              {showLabel && <span>Channel</span>}
            </>
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent
        className="w-auto p-0"
        align="start"
        onCloseAutoFocus={onCloseAutoFocus}
      >
        <ChannelPicker value={value} onChange={onChange} onClose={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}

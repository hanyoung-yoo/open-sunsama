import { CalendarCheck, ChevronDown, Moon, Sun, Target } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { format } from "date-fns";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui";

/** Header menu: the daily and weekly rituals. */
export function RitualsMenu() {
  const today = format(new Date(), "yyyy-MM-dd");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="inline-flex items-center gap-1.5 rounded px-2 py-1 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground"
        >
          <CalendarCheck className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Rituals</span>
          <ChevronDown className="h-3 w-3" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-48">
        <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-muted-foreground">Daily rituals</DropdownMenuLabel>
        <DropdownMenuItem asChild>
          <Link to="/app/plan/$date" params={{ date: today }}><Sun className="mr-2 h-4 w-4" />Plan</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/app/shutdown/$date" params={{ date: today }}><Moon className="mr-2 h-4 w-4" />Shutdown</Link>
        </DropdownMenuItem>
        <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-muted-foreground">Weekly</DropdownMenuLabel>
        <DropdownMenuItem asChild>
          <Link to="/app/week"><Target className="mr-2 h-4 w-4" />This week</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/app/week/plan"><Target className="mr-2 h-4 w-4" />Weekly plan</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/app/week/review"><Target className="mr-2 h-4 w-4" />Weekly review</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

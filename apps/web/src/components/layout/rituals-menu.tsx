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
          <span className="hidden sm:inline">루틴</span>
          <ChevronDown className="h-3 w-3" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-48">
        <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-muted-foreground">하루 루틴</DropdownMenuLabel>
        <DropdownMenuItem asChild>
          <Link to="/app/plan/$date" params={{ date: today }}><Sun className="mr-2 h-4 w-4" />하루 계획</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/app/shutdown/$date" params={{ date: today }}><Moon className="mr-2 h-4 w-4" />하루 마무리</Link>
        </DropdownMenuItem>
        <DropdownMenuLabel className="text-[11px] uppercase tracking-wide text-muted-foreground">주간</DropdownMenuLabel>
        <DropdownMenuItem asChild>
          <Link to="/app/week"><Target className="mr-2 h-4 w-4" />이번 주</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/app/week/plan"><Target className="mr-2 h-4 w-4" />주간 계획</Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to="/app/week/review"><Target className="mr-2 h-4 w-4" />주간 회고</Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

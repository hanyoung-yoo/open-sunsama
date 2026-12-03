import { format } from "date-fns";
import type { TimeBlockFilterInput } from "@open-sunsama/types";

/** The API's most blocks per page. */
const MAX_BLOCKS = 500;

/**
 * Blocks whose local day falls in [start, end]. The API filters by day
 * (`from` / `to`); it used to be sent `startTimeFrom` / `startTimeTo`, which
 * it ignores, so the 3-day, week and month views got the user's first 50
 * blocks ever instead of the ones in view.
 */
export function dateRangeFilter(start: Date, end: Date): TimeBlockFilterInput {
  return {
    from: format(start, "yyyy-MM-dd"),
    to: format(end, "yyyy-MM-dd"),
    limit: MAX_BLOCKS,
  };
}

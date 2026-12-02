import { Navigate } from "@tanstack/react-router";
import { format } from "date-fns";

/** /app/plan with no date opens today's planning ritual. */
export default function PlanIndexPage() {
  return <Navigate to="/app/plan/$date" params={{ date: format(new Date(), "yyyy-MM-dd") }} replace />;
}

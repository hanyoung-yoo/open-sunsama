import { createElement } from "react";
import { renderToString } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterAll, beforeAll, expect, it, vi } from "vitest";
import { setUses24HourClock } from "@/lib/time-format";
import { MobileMultiDayView } from "./mobile-multi-day-view";

// The view only reads (empty) queries here; no signed-in user is needed.
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: null }) }));

beforeAll(() => {
  setUses24HourClock(false);
  vi.stubGlobal("window", { innerWidth: 320 });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} });
});
afterAll(() => {
  setUses24HourClock(null);
  vi.unstubAllGlobals();
});

// "오전 10시" at 9px is about 37px wide: a w-10 gutter wraps it onto two
// lines. Node has no layout engine, so this pins the classes that decide it.
it.each([3, 7])("keeps %i-day hour labels on one line", (count) => {
  const days = Array.from(
    { length: count },
    (_, i) => new Date(2026, 11, 1 + i)
  );
  const noop = () => {};
  const html = renderToString(
    createElement(
      QueryClientProvider,
      { client: new QueryClient() },
      createElement(MobileMultiDayView, {
        days,
        onSelectDate: noop,
        onEventClick: noop,
        eventTools: () => ({ edit: false }) as never,
        onBlockClick: noop,
        selection: { selectedId: null, dispatch: noop } as never,
        onOpenDay: noop,
      })
    )
  );

  for (const label of ["오전 10시", "오전 11시", "오후 12시"]) {
    const span = html.match(
      new RegExp(`<span class="([^"]*)">${label}</span>`)
    );
    expect(span?.[1]).toContain("whitespace-nowrap");
  }
  // The header's spacer and the hour gutter stay the same width, so the day
  // headers line up with their columns.
  expect(
    html.match(/class="w-11 shrink-0 border-r bg-muted\/30"/g)
  ).toHaveLength(2);
});

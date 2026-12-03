/**
 * A queue-backed fake Drizzle client for route tests. Each awaited query
 * pops the next prepared result; the WHERE predicates stay real SQL so tests
 * can check ownership filters.
 */
import { vi } from "vitest";
import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";

export function createMockDb() {
  const state = {
    results: [] as unknown[][],
    predicates: [] as SQL[],
    values: [] as unknown[],
    sets: [] as unknown[],
  };
  function chain(): Record<string, unknown> {
    const node: Record<string, unknown> = {
      from: () => chain(),
      set: (v: unknown) => {
        state.sets.push(v);
        return chain();
      },
      values: (v: unknown) => {
        state.values.push(v);
        return chain();
      },
      where: (p: SQL) => {
        state.predicates.push(p);
        return chain();
      },
      orderBy: () => chain(),
      limit: () => chain(),
      onConflictDoNothing: () => chain(),
      onConflictDoUpdate: () => chain(),
      innerJoin: () => chain(),
      leftJoin: () => chain(),
      for: () => chain(),
      offset: () => chain(),
      returning: async () => state.results.shift() ?? [],
      then: (resolve: (v: unknown[]) => unknown) =>
        Promise.resolve(state.results.shift() ?? []).then(resolve),
    };
    return node;
  }
  const db: Record<string, unknown> = {
    select: vi.fn(() => chain()),
    insert: vi.fn(() => chain()),
    update: vi.fn(() => chain()),
    delete: vi.fn(() => chain()),
  };
  // Transactions run on the same fake: the queue order is what matters.
  db.transaction = vi.fn(async (run: (tx: unknown) => unknown) => run(db));
  return { db, state };
}

export function sqlOf(p: SQL) {
  return new PgDialect().sqlToQuery(p);
}

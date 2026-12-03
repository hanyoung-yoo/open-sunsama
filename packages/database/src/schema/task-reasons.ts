import { pgTable, uuid, varchar, text, timestamp, index } from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";
import { users } from "./users";
import { tasks } from "./tasks";

/**
 * Why a task slipped: finished late, left unfinished (rolled over), or
 * dropped as "won't do". A task can collect several over its life, one per
 * slip, so these are rows rather than a field on the task.
 */
export const TASK_REASON_KINDS = ["late", "incomplete", "wont_do"] as const;
export type TaskReasonKind = (typeof TASK_REASON_KINDS)[number];

export const taskReasons = pgTable(
  "task_reasons",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    taskId: uuid("task_id")
      .notNull()
      .references(() => tasks.id, { onDelete: "cascade" }),
    kind: varchar("kind", { length: 16 }).$type<TaskReasonKind>().notNull(),
    chips: text("chips")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    note: text("note"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("task_reasons_user_created_idx").on(table.userId, table.createdAt),
    index("task_reasons_task_idx").on(table.taskId),
  ]
);

export const taskReasonsRelations = relations(taskReasons, ({ one }) => ({
  user: one(users, { fields: [taskReasons.userId], references: [users.id] }),
  task: one(tasks, { fields: [taskReasons.taskId], references: [tasks.id] }),
}));

export type TaskReason = typeof taskReasons.$inferSelect;
export type NewTaskReason = typeof taskReasons.$inferInsert;

import {
  pgTable,
  uuid,
  varchar,
  text,
  date,
  integer,
  timestamp,
  index,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { users } from "./users";
import { channels } from "./channels";

export const OBJECTIVE_PERIOD_INTERVALS = ["week"] as const;
export type ObjectivePeriodInterval = (typeof OBJECTIVE_PERIOD_INTERVALS)[number];

/** A weekly objective. `periodStart` is the first day of the week it belongs to. */
export const objectives = pgTable(
  "objectives",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    text: varchar("text", { length: 500 }).notNull(),
    periodStart: date("period_start").notNull(),
    periodInterval: varchar("period_interval", { length: 10 })
      .$type<ObjectivePeriodInterval>()
      .notNull()
      .default("week"),
    timeEstimateMins: integer("time_estimate_mins"),
    completedAt: timestamp("completed_at"),
    position: integer("position").notNull().default(0),
    channelId: uuid("channel_id").references(() => channels.id, {
      onDelete: "set null",
    }),
    notes: text("notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("objectives_user_period_idx").on(table.userId, table.periodStart),
  ]
);

export const objectivesRelations = relations(objectives, ({ one }) => ({
  user: one(users, { fields: [objectives.userId], references: [users.id] }),
  channel: one(channels, {
    fields: [objectives.channelId],
    references: [channels.id],
  }),
}));

export type Objective = typeof objectives.$inferSelect;
export type NewObjective = typeof objectives.$inferInsert;

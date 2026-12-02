import {
  pgTable,
  uuid,
  varchar,
  text,
  date,
  integer,
  timestamp,
  jsonb,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { users } from "./users";
import { tasks } from "./tasks";

/** One highlighted item in a daily shutdown. */
export interface DailyWrapHighlight {
  taskId?: string;
  title: string;
  note?: string;
}

/** The daily shutdown record: reflection, mood emoji and highlights. */
export const dailyWraps = pgTable(
  "daily_wraps",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    notes: text("notes"),
    emoji: varchar("emoji", { length: 16 }),
    highlights: jsonb("highlights")
      .$type<DailyWrapHighlight[]>()
      .notNull()
      .default([]),
    plannedMins: integer("planned_mins").notNull().default(0),
    actualMins: integer("actual_mins").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("daily_wraps_user_date_unique_idx").on(table.userId, table.date),
  ]
);

/** The daily plan write-up from the planning ritual. */
export const dailyPlans = pgTable(
  "daily_plans",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    date: date("date").notNull(),
    text: text("text"),
    /** When the planning ritual was finished; null while still a draft. */
    completedAt: timestamp("completed_at"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("daily_plans_user_date_unique_idx").on(table.userId, table.date),
  ]
);

/** Notes for the weekly planning and review rituals. `weekStart` is the week's first day. */
export const weeklyReviews = pgTable(
  "weekly_reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    weekStart: date("week_start").notNull(),
    planNotes: text("plan_notes"),
    reviewNotes: text("review_notes"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("weekly_reviews_user_week_unique_idx").on(
      table.userId,
      table.weekStart
    ),
  ]
);

export const FOCUS_SESSION_KINDS = ["focus", "break"] as const;
export type FocusSessionKind = (typeof FOCUS_SESSION_KINDS)[number];
export const FOCUS_SESSION_STATUSES = [
  "running",
  "completed",
  "cancelled",
] as const;
export type FocusSessionStatus = (typeof FOCUS_SESSION_STATUSES)[number];

/** A pomodoro interval: a focus stretch on a task, or a break. */
export const focusSessions = pgTable(
  "focus_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    taskId: uuid("task_id").references(() => tasks.id, { onDelete: "set null" }),
    kind: varchar("kind", { length: 8 }).$type<FocusSessionKind>().notNull(),
    startedAt: timestamp("started_at").notNull(),
    endedAt: timestamp("ended_at"),
    targetMins: integer("target_mins").notNull(),
    status: varchar("status", { length: 10 })
      .$type<FocusSessionStatus>()
      .notNull()
      .default("running"),
    createdAt: timestamp("created_at").defaultNow().notNull(),
  },
  (table) => [
    index("focus_sessions_user_started_idx").on(table.userId, table.startedAt),
  ]
);

export const dailyWrapsRelations = relations(dailyWraps, ({ one }) => ({
  user: one(users, { fields: [dailyWraps.userId], references: [users.id] }),
}));
export const dailyPlansRelations = relations(dailyPlans, ({ one }) => ({
  user: one(users, { fields: [dailyPlans.userId], references: [users.id] }),
}));
export const weeklyReviewsRelations = relations(weeklyReviews, ({ one }) => ({
  user: one(users, { fields: [weeklyReviews.userId], references: [users.id] }),
}));
export const focusSessionsRelations = relations(focusSessions, ({ one }) => ({
  user: one(users, { fields: [focusSessions.userId], references: [users.id] }),
  task: one(tasks, { fields: [focusSessions.taskId], references: [tasks.id] }),
}));

export type DailyWrap = typeof dailyWraps.$inferSelect;
export type DailyPlan = typeof dailyPlans.$inferSelect;
export type WeeklyReview = typeof weeklyReviews.$inferSelect;
export type FocusSession = typeof focusSessions.$inferSelect;

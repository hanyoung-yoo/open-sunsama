import {
  pgTable,
  uuid,
  varchar,
  integer,
  boolean,
  timestamp,
  index,
  uniqueIndex,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { users } from "./users";

/** Name of the channel every user gets automatically. */
export const DEFAULT_CHANNEL_NAME = "일반";

/**
 * Channels group tasks by area of life or work (Sunsama calls them streams).
 * `category` is an optional group name used to cluster channels in settings
 * and in the filter menu.
 */
export const channels = pgTable(
  "channels",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 80 }).notNull(),
    /** hex color, e.g. "#6366F1" */
    color: varchar("color", { length: 7 }).notNull().default("#6366F1"),
    category: varchar("category", { length: 80 }),
    position: integer("position").notNull().default(0),
    archived: boolean("archived").notNull().default(false),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("channels_user_position_idx").on(table.userId, table.position),
    uniqueIndex("channels_user_name_unique_idx").on(table.userId, table.name),
  ]
);

export const channelsRelations = relations(channels, ({ one }) => ({
  user: one(users, { fields: [channels.userId], references: [users.id] }),
}));

export type Channel = typeof channels.$inferSelect;
export type NewChannel = typeof channels.$inferInsert;

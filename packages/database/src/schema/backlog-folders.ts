import {
  pgTable,
  uuid,
  varchar,
  integer,
  timestamp,
  index,
} from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { users } from "./users";

/** A named folder in the backlog sidebar. Tasks point at it via `backlogFolderId`. */
export const backlogFolders = pgTable(
  "backlog_folders",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 120 }).notNull(),
    position: integer("position").notNull().default(0),
    createdAt: timestamp("created_at").defaultNow().notNull(),
    updatedAt: timestamp("updated_at").defaultNow().notNull(),
  },
  (table) => [
    index("backlog_folders_user_position_idx").on(table.userId, table.position),
  ]
);

export const backlogFoldersRelations = relations(backlogFolders, ({ one }) => ({
  user: one(users, { fields: [backlogFolders.userId], references: [users.id] }),
}));

export type BacklogFolder = typeof backlogFolders.$inferSelect;
export type NewBacklogFolder = typeof backlogFolders.$inferInsert;

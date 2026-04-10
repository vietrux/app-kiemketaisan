import { sql } from "drizzle-orm"
import {
  sqliteTable,
  text,
  integer,
  real,
  primaryKey,
  uniqueIndex,
  index,
} from "drizzle-orm/sqlite-core"

export const users = sqliteTable("users", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  role: text("role", { enum: ["admin", "mod"] }).notNull(),
  pinHash: text("pin_hash").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
})

export const assets = sqliteTable(
  "assets",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    code: text("code").notNull(),
    name: text("name").notNull(),
    category: text("category"),
    defaultLocation: text("default_location"),
    purchaseDate: text("purchase_date"),
    origin: text("origin"),
    originalValue: real("original_value"),
    qrToken: text("qr_token").notNull(),
    notes: text("notes"),
    // mẫu kiểm kê fields
    userName: text("user_name"),
    department: text("department"),
    location: text("location"),
    usageStatus: text("usage_status"),
    // ownership + empty-slot tracking
    createdBy: integer("created_by").references(() => users.id),
    isEmpty: integer("is_empty").notNull().default(0),
    createdAt: integer("created_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
    updatedAt: integer("updated_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => ({
    codeUnique: uniqueIndex("assets_code_unique").on(t.code),
    qrUnique: uniqueIndex("assets_qr_token_unique").on(t.qrToken),
    nameIdx: index("assets_name_idx").on(t.name),
    categoryIdx: index("assets_category_idx").on(t.category),
    isEmptyIdx: index("assets_is_empty_idx").on(t.isEmpty),
    createdByIdx: index("assets_created_by_idx").on(t.createdBy),
  })
)

export const assetImages = sqliteTable("asset_images", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  assetId: integer("asset_id")
    .notNull()
    .references(() => assets.id, { onDelete: "cascade" }),
  objectKey: text("object_key").notNull(),
  kind: text("kind", { enum: ["original", "latest"] }).notNull().default("original"),
  sortOrder: integer("sort_order").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
})

export const campaigns = sqliteTable("campaigns", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  name: text("name").notNull(),
  description: text("description"),
  startDate: text("start_date"),
  endDate: text("end_date"),
  status: text("status", { enum: ["draft", "active", "closed"] })
    .notNull()
    .default("draft"),
  createdBy: integer("created_by")
    .notNull()
    .references(() => users.id),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
})

export const campaignScopes = sqliteTable(
  "campaign_scopes",
  {
    campaignId: integer("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    assetId: integer("asset_id")
      .notNull()
      .references(() => assets.id, { onDelete: "cascade" }),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.campaignId, t.assetId] }),
  })
)

export const inventoryChecks = sqliteTable(
  "inventory_checks",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    campaignId: integer("campaign_id")
      .notNull()
      .references(() => campaigns.id, { onDelete: "cascade" }),
    assetId: integer("asset_id")
      .notNull()
      .references(() => assets.id, { onDelete: "cascade" }),
    inspectorId: integer("inspector_id")
      .notNull()
      .references(() => users.id),
    actualLocation: text("actual_location"),
    condition: text("condition", {
      enum: ["good", "damaged", "missing", "needs_repair"],
    }).notNull(),
    notes: text("notes"),
    checkedAt: integer("checked_at", { mode: "timestamp" })
      .notNull()
      .default(sql`(unixepoch())`),
  },
  (t) => ({
    uniqCampaignAsset: uniqueIndex("inventory_checks_campaign_asset_unique").on(
      t.campaignId,
      t.assetId
    ),
  })
)

export const checkImages = sqliteTable("check_images", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  checkId: integer("check_id")
    .notNull()
    .references(() => inventoryChecks.id, { onDelete: "cascade" }),
  objectKey: text("object_key").notNull(),
  createdAt: integer("created_at", { mode: "timestamp" })
    .notNull()
    .default(sql`(unixepoch())`),
})

export type User = typeof users.$inferSelect
export type NewUser = typeof users.$inferInsert
export type Asset = typeof assets.$inferSelect
export type NewAsset = typeof assets.$inferInsert
export type Campaign = typeof campaigns.$inferSelect
export type InventoryCheck = typeof inventoryChecks.$inferSelect

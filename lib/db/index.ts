import { drizzle } from "drizzle-orm/better-sqlite3"
import Database from "better-sqlite3"
import fs from "node:fs"
import path from "node:path"
import * as schema from "./schema"

const DB_DIR = path.join(process.cwd(), "data")
const DB_PATH = path.join(DB_DIR, "app.db")

if (!fs.existsSync(DB_DIR)) {
  fs.mkdirSync(DB_DIR, { recursive: true })
}

// Singleton so Next.js hot-reload doesn't open many connections
const globalForDb = globalThis as unknown as {
  sqlite?: Database.Database
}

const sqlite =
  globalForDb.sqlite ??
  (() => {
    const s = new Database(DB_PATH)
    s.pragma("journal_mode = WAL")
    s.pragma("foreign_keys = ON")
    return s
  })()

if (process.env.NODE_ENV !== "production") globalForDb.sqlite = sqlite

export const db = drizzle(sqlite, { schema })
export { schema }

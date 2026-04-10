import { drizzle } from "drizzle-orm/better-sqlite3"
import Database from "better-sqlite3"
import bcrypt from "bcryptjs"
import fs from "node:fs"
import path from "node:path"
import * as schema from "./schema"
import { eq } from "drizzle-orm"

const DB_DIR = path.join(process.cwd(), "data")
const DB_PATH = path.join(DB_DIR, "app.db")

if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true })

const sqlite = new Database(DB_PATH)
sqlite.pragma("journal_mode = WAL")
sqlite.pragma("foreign_keys = ON")
const db = drizzle(sqlite, { schema })

async function seed() {
  const seedUsers = [
    { name: "Admin", role: "admin" as const, pin: "123456" },
    { name: "Kiểm kê viên", role: "mod" as const, pin: "000000" },
  ]

  for (const u of seedUsers) {
    const existing = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.name, u.name))
      .limit(1)

    if (existing.length === 0) {
      const pinHash = await bcrypt.hash(u.pin, 10)
      await db.insert(schema.users).values({
        name: u.name,
        role: u.role,
        pinHash,
      })
      console.log(`✅ Created ${u.role}: ${u.name} (PIN: ${u.pin})`)
    } else {
      console.log(`ℹ️  ${u.role} "${u.name}" already exists (PIN unchanged)`)
    }
  }

  console.log("\n=== Seeded credentials ===")
  console.log("Admin         → name: Admin           PIN: 123456")
  console.log("Kiểm kê viên  → name: Kiểm kê viên    PIN: 000000")
  console.log("==========================\n")
}

seed()
  .then(() => {
    sqlite.close()
    process.exit(0)
  })
  .catch((e) => {
    console.error(e)
    sqlite.close()
    process.exit(1)
  })

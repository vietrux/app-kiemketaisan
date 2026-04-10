import { drizzle } from "drizzle-orm/better-sqlite3"
import Database from "better-sqlite3"
import bcrypt from "bcryptjs"
import fs from "node:fs"
import path from "node:path"
import { nanoid } from "nanoid"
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

  // --- Sample assets for demo ---
  const sampleAssets: Array<{
    code: string
    name: string
    category: string
    defaultLocation: string
    purchaseDate: string
    origin: string
    originalValue: number
    notes?: string
  }> = [
    { code: "TS-001", name: "Laptop Dell Latitude 5540", category: "Thiết bị IT", defaultLocation: "Phòng Kế toán - Bàn 1", purchaseDate: "2024-03-15", origin: "Trung Quốc", originalValue: 22500000, notes: "Cấp cho chị Lan" },
    { code: "TS-002", name: "Máy in Canon LBP6230dn", category: "Thiết bị IT", defaultLocation: "Phòng Kế toán", purchaseDate: "2023-11-02", origin: "Việt Nam", originalValue: 4200000 },
    { code: "TS-003", name: "Màn hình Dell 24\" P2422H", category: "Thiết bị IT", defaultLocation: "Phòng Kế toán - Bàn 1", purchaseDate: "2024-03-15", origin: "Trung Quốc", originalValue: 4500000 },
    { code: "TS-004", name: "Điều hoà Daikin 1.5HP Inverter", category: "Thiết bị điện", defaultLocation: "Phòng họp lớn", purchaseDate: "2022-06-20", origin: "Thái Lan", originalValue: 15800000 },
    { code: "TS-005", name: "Bàn làm việc gỗ MDF 1m4", category: "Nội thất", defaultLocation: "Phòng Kinh doanh", purchaseDate: "2023-01-10", origin: "Việt Nam", originalValue: 1850000 },
    { code: "TS-006", name: "Ghế xoay văn phòng lưng lưới", category: "Nội thất", defaultLocation: "Phòng Kinh doanh", purchaseDate: "2023-01-10", origin: "Việt Nam", originalValue: 1250000 },
    { code: "TS-007", name: "Tủ hồ sơ 4 ngăn Hoà Phát", category: "Nội thất", defaultLocation: "Phòng Kế toán", purchaseDate: "2022-08-05", origin: "Việt Nam", originalValue: 3600000 },
    { code: "TS-008", name: "Máy chiếu Epson EB-X41", category: "Thiết bị trình chiếu", defaultLocation: "Phòng họp lớn", purchaseDate: "2023-05-18", origin: "Nhật Bản", originalValue: 11200000 },
    { code: "TS-009", name: "Màn chiếu treo tường 100\"", category: "Thiết bị trình chiếu", defaultLocation: "Phòng họp lớn", purchaseDate: "2023-05-18", origin: "Trung Quốc", originalValue: 2100000 },
    { code: "TS-010", name: "Tivi Samsung 55\" 4K Crystal", category: "Thiết bị điện", defaultLocation: "Sảnh tiếp khách", purchaseDate: "2024-01-25", origin: "Hàn Quốc", originalValue: 14900000 },
    { code: "TS-011", name: "Router Wi-Fi TP-Link AX3000", category: "Thiết bị IT", defaultLocation: "Phòng Server", purchaseDate: "2024-02-12", origin: "Trung Quốc", originalValue: 2450000 },
    { code: "TS-012", name: "Switch Cisco SG350-28", category: "Thiết bị IT", defaultLocation: "Phòng Server - Rack 1", purchaseDate: "2022-04-30", origin: "Mỹ", originalValue: 18500000, notes: "Bảo hành LT" },
    { code: "TS-013", name: "UPS Santak 2000VA", category: "Thiết bị IT", defaultLocation: "Phòng Server - Rack 1", purchaseDate: "2023-09-14", origin: "Trung Quốc", originalValue: 5800000 },
    { code: "TS-014", name: "Két sắt Welko KS90", category: "Thiết bị an ninh", defaultLocation: "Phòng Giám đốc", purchaseDate: "2021-12-01", origin: "Việt Nam", originalValue: 4500000 },
    { code: "TS-015", name: "Camera IP Hikvision 4MP", category: "Thiết bị an ninh", defaultLocation: "Sảnh tiếp khách", purchaseDate: "2023-07-22", origin: "Trung Quốc", originalValue: 1850000 },
    { code: "CCDC-001", name: "Bình chữa cháy CO2 5kg", category: "An toàn", defaultLocation: "Hành lang tầng 2", purchaseDate: "2024-06-01", origin: "Việt Nam", originalValue: 650000 },
    { code: "CCDC-002", name: "Đèn LED thả trần 40W", category: "Thiết bị điện", defaultLocation: "Phòng Kinh doanh", purchaseDate: "2023-03-08", origin: "Việt Nam", originalValue: 420000 },
    { code: "CCDC-003", name: "Quạt cây Asia 3 cánh", category: "Thiết bị điện", defaultLocation: "Kho tầng 1", purchaseDate: "2022-05-14", origin: "Việt Nam", originalValue: 780000 },
    { code: "CCDC-004", name: "Ấm siêu tốc Sunhouse 1.8L", category: "Dụng cụ bếp", defaultLocation: "Pantry", purchaseDate: "2024-02-20", origin: "Việt Nam", originalValue: 380000 },
    { code: "CCDC-005", name: "Tủ lạnh mini Aqua 90L", category: "Dụng cụ bếp", defaultLocation: "Pantry", purchaseDate: "2023-10-05", origin: "Việt Nam", originalValue: 3200000 },
    { code: "CCDC-006", name: "Máy lọc nước Karofi 9 cấp", category: "Dụng cụ bếp", defaultLocation: "Pantry", purchaseDate: "2023-04-17", origin: "Việt Nam", originalValue: 5400000 },
    { code: "CCDC-007", name: "Bàn họp gỗ veneer 2m4", category: "Nội thất", defaultLocation: "Phòng họp lớn", purchaseDate: "2022-07-12", origin: "Việt Nam", originalValue: 6800000 },
    { code: "CCDC-008", name: "Ghế họp chân quỳ Hoà Phát", category: "Nội thất", defaultLocation: "Phòng họp lớn", purchaseDate: "2022-07-12", origin: "Việt Nam", originalValue: 850000 },
    { code: "CCDC-009", name: "Bảng trắng từ 1m2x2m", category: "Văn phòng phẩm", defaultLocation: "Phòng họp lớn", purchaseDate: "2023-02-03", origin: "Việt Nam", originalValue: 950000 },
    { code: "CCDC-010", name: "Máy huỷ tài liệu Silicon PS-800C", category: "Văn phòng phẩm", defaultLocation: "Phòng Kế toán", purchaseDate: "2023-08-29", origin: "Hàn Quốc", originalValue: 2750000 },
  ]

  let created = 0
  let existed = 0
  for (const a of sampleAssets) {
    const existing = await db
      .select({ id: schema.assets.id })
      .from(schema.assets)
      .where(eq(schema.assets.code, a.code))
      .limit(1)
    if (existing.length) {
      existed++
      continue
    }
    await db.insert(schema.assets).values({
      code: a.code,
      name: a.name,
      category: a.category,
      defaultLocation: a.defaultLocation,
      purchaseDate: a.purchaseDate,
      origin: a.origin,
      originalValue: a.originalValue,
      notes: a.notes ?? null,
      qrToken: nanoid(12),
    })
    created++
  }
  console.log(`📦 Sample assets: ${created} mới, ${existed} đã có (tổng ${sampleAssets.length})`)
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

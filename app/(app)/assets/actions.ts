"use server"

import { z } from "zod"
import { nanoid } from "nanoid"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { eq, and, ne, desc, like } from "drizzle-orm"
import { db, schema } from "@/lib/db"
import { getSession, type SessionPayload } from "@/lib/auth/session"
import { AssetSchema } from "@/lib/assets/schema"
import { deleteObject, BUCKET } from "@/lib/storage/s3"

async function requireStaff(): Promise<SessionPayload> {
  const s = await getSession()
  if (!s) throw new Error("Chưa đăng nhập")
  if (s.role !== "admin" && s.role !== "mod") throw new Error("Không có quyền")
  return s
}

async function requireAdmin(): Promise<SessionPayload> {
  const s = await getSession()
  if (!s) throw new Error("Chưa đăng nhập")
  if (s.role !== "admin") throw new Error("Chỉ quản trị viên")
  return s
}

export type ActionResult<T = unknown> =
  | { ok: true; data?: T }
  | { ok: false; error: string }

function normalize(d: z.infer<typeof AssetSchema>) {
  const str = (v: string | null | undefined) => (v ? v : null)
  return {
    code: d.code,
    name: d.name,
    category: str(d.category),
    defaultLocation: str(d.defaultLocation),
    purchaseDate: str(d.purchaseDate),
    origin: str(d.origin),
    originalValue: d.originalValue,
    notes: str(d.notes),
    userName: str(d.userName),
    department: str(d.department),
    location: str(d.location),
    usageStatus: str(d.usageStatus),
  }
}

export async function createAssetAction(input: unknown): Promise<ActionResult<{ id: number }>> {
  try {
    const session = await requireStaff()
    const parsed = AssetSchema.safeParse(input)
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" }
    }
    const d = normalize(parsed.data)

    const existing = await db
      .select({ id: schema.assets.id })
      .from(schema.assets)
      .where(eq(schema.assets.code, d.code))
      .limit(1)
    if (existing.length > 0) {
      return { ok: false, error: `Mã tài sản "${d.code}" đã tồn tại` }
    }

    const qrToken = nanoid(12)
    const result = await db
      .insert(schema.assets)
      .values({
        ...d,
        qrToken,
        createdBy: Number(session.sub),
        isEmpty: 0,
      })
      .returning({ id: schema.assets.id })

    revalidatePath("/assets")
    return { ok: true, data: { id: result[0].id } }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Lỗi không xác định" }
  }
}

export async function updateAssetAction(id: number, input: unknown): Promise<ActionResult> {
  try {
    const session = await requireStaff()
    const parsed = AssetSchema.safeParse(input)
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" }
    }
    const d = normalize(parsed.data)

    // Ownership check for mod: can only update own assets
    if (session.role === "mod") {
      const own = await db
        .select({ createdBy: schema.assets.createdBy })
        .from(schema.assets)
        .where(eq(schema.assets.id, id))
        .limit(1)
      if (!own.length) return { ok: false, error: "Không tìm thấy tài sản" }
      if (own[0].createdBy !== Number(session.sub)) {
        return { ok: false, error: "Bạn chỉ có thể sửa tài sản do mình tạo" }
      }
    }

    const dupe = await db
      .select({ id: schema.assets.id })
      .from(schema.assets)
      .where(and(eq(schema.assets.code, d.code), ne(schema.assets.id, id)))
      .limit(1)
    if (dupe.length > 0) {
      return { ok: false, error: `Mã tài sản "${d.code}" đã tồn tại` }
    }

    // If the asset was an empty slot and is now getting a real name, clear isEmpty
    await db
      .update(schema.assets)
      .set({
        ...d,
        isEmpty: 0,
        updatedAt: new Date(),
      })
      .where(eq(schema.assets.id, id))

    revalidatePath("/assets")
    revalidatePath(`/assets/${id}`)
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Lỗi không xác định" }
  }
}

export async function deleteAssetAction(id: number): Promise<ActionResult> {
  try {
    const session = await requireStaff()

    const rows = await db
      .select({ id: schema.assets.id, createdBy: schema.assets.createdBy })
      .from(schema.assets)
      .where(eq(schema.assets.id, id))
      .limit(1)
    if (!rows.length) return { ok: false, error: "Không tìm thấy tài sản" }

    // Mod may only delete assets they themselves created
    if (session.role === "mod" && rows[0].createdBy !== Number(session.sub)) {
      return { ok: false, error: "Bạn chỉ có thể xoá tài sản do mình tạo" }
    }

    const imgs = await db
      .select({ key: schema.assetImages.objectKey })
      .from(schema.assetImages)
      .where(eq(schema.assetImages.assetId, id))
    await db.delete(schema.assets).where(eq(schema.assets.id, id))
    await Promise.allSettled(imgs.map((i) => deleteObject(i.key)))
    revalidatePath("/assets")
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Lỗi không xác định" }
  }
}

export async function deleteAssetImage(imageId: number): Promise<ActionResult> {
  try {
    const session = await requireStaff()
    const row = await db
      .select({
        id: schema.assetImages.id,
        assetId: schema.assetImages.assetId,
        objectKey: schema.assetImages.objectKey,
        ownerId: schema.assets.createdBy,
      })
      .from(schema.assetImages)
      .leftJoin(schema.assets, eq(schema.assets.id, schema.assetImages.assetId))
      .where(eq(schema.assetImages.id, imageId))
      .limit(1)
    if (!row.length) return { ok: false, error: "Không tìm thấy ảnh" }
    const img = row[0]
    if (session.role === "mod" && img.ownerId !== Number(session.sub)) {
      return { ok: false, error: "Bạn chỉ có thể xoá ảnh của tài sản do mình tạo" }
    }
    await db.delete(schema.assetImages).where(eq(schema.assetImages.id, imageId))
    await deleteObject(img.objectKey).catch(() => {})
    revalidatePath(`/assets/${img.assetId}`)
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Lỗi không xác định" }
  }
}

// ─── Bulk empty slot creation ─────────────────────────────────────────────
const BulkEmptySchema = z.object({
  count: z.number().int().positive().max(500),
  prefix: z.string().min(1).max(32).default("TS-HC-2026-"),
  startFrom: z.number().int().positive().optional(),
})

function pad(n: number, width = 6) {
  return n.toString().padStart(width, "0")
}

export async function createBulkEmptyAssetsAction(
  input: unknown
): Promise<ActionResult<{ created: number; firstCode: string; lastCode: string }>> {
  try {
    const session = await requireStaff()
    const parsed = BulkEmptySchema.safeParse(input)
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" }
    }
    const { count, prefix } = parsed.data

    // Find the largest existing numeric suffix for this prefix
    let start = parsed.data.startFrom ?? 1
    if (!parsed.data.startFrom) {
      const lastRow = await db
        .select({ code: schema.assets.code })
        .from(schema.assets)
        .where(like(schema.assets.code, `${prefix}%`))
        .orderBy(desc(schema.assets.code))
        .limit(1)
      if (lastRow.length) {
        const tail = lastRow[0].code.slice(prefix.length)
        const n = parseInt(tail, 10)
        if (Number.isFinite(n)) start = n + 1
      }
    }

    const codes: string[] = []
    for (let i = 0; i < count; i++) {
      codes.push(`${prefix}${pad(start + i)}`)
    }

    // Verify no duplicates exist before inserting
    for (const code of codes) {
      const exists = await db
        .select({ id: schema.assets.id })
        .from(schema.assets)
        .where(eq(schema.assets.code, code))
        .limit(1)
      if (exists.length) {
        return { ok: false, error: `Mã "${code}" đã tồn tại. Hãy chọn prefix/khởi đầu khác.` }
      }
    }

    const rows = codes.map((code) => ({
      code,
      name: "(chưa điền)",
      qrToken: nanoid(12),
      createdBy: Number(session.sub),
      isEmpty: 1 as const,
    }))

    const BATCH = 100
    for (let i = 0; i < rows.length; i += BATCH) {
      await db.insert(schema.assets).values(rows.slice(i, i + BATCH))
    }

    revalidatePath("/assets")
    return {
      ok: true,
      data: { created: rows.length, firstCode: codes[0], lastCode: codes[codes.length - 1] },
    }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Lỗi không xác định" }
  }
}

// Bulk delete (used by "select all empty" feature). Honors mod ownership.
export async function bulkDeleteAssetsAction(
  ids: number[]
): Promise<ActionResult<{ deleted: number; skipped: number }>> {
  try {
    const session = await requireStaff()
    if (!Array.isArray(ids) || ids.length === 0) {
      return { ok: false, error: "Chưa chọn tài sản nào" }
    }
    let deleted = 0
    let skipped = 0
    for (const id of ids) {
      const rows = await db
        .select({ id: schema.assets.id, createdBy: schema.assets.createdBy })
        .from(schema.assets)
        .where(eq(schema.assets.id, id))
        .limit(1)
      if (!rows.length) {
        skipped++
        continue
      }
      if (session.role === "mod" && rows[0].createdBy !== Number(session.sub)) {
        skipped++
        continue
      }
      const imgs = await db
        .select({ key: schema.assetImages.objectKey })
        .from(schema.assetImages)
        .where(eq(schema.assetImages.assetId, id))
      await db.delete(schema.assets).where(eq(schema.assets.id, id))
      await Promise.allSettled(imgs.map((i) => deleteObject(i.key)))
      deleted++
    }
    revalidatePath("/assets")
    return { ok: true, data: { deleted, skipped } }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Lỗi không xác định" }
  }
}

// ─── CSV import ───────────────────────────────────────────────────────────
const CsvRowSchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  category: z.string().optional(),
  defaultLocation: z.string().optional(),
  purchaseDate: z.string().optional(),
  origin: z.string().optional(),
  originalValue: z.union([z.string(), z.number()]).optional(),
  notes: z.string().optional(),
  userName: z.string().optional(),
  department: z.string().optional(),
  location: z.string().optional(),
  usageStatus: z.string().optional(),
})
const CsvPayloadSchema = z.object({
  rows: z.array(CsvRowSchema).min(1).max(5000),
})

export async function importAssetsCsv(input: unknown): Promise<
  ActionResult<{ inserted: number; skipped: number; errors: string[] }>
> {
  try {
    const session = await requireStaff()
    const parsed = CsvPayloadSchema.safeParse(input)
    if (!parsed.success) {
      return { ok: false, error: "Dữ liệu CSV không hợp lệ" }
    }
    const rows = parsed.data.rows
    let inserted = 0
    let skipped = 0
    const errors: string[] = []

    for (const [idx, r] of rows.entries()) {
      try {
        const existing = await db
          .select({ id: schema.assets.id })
          .from(schema.assets)
          .where(eq(schema.assets.code, r.code))
          .limit(1)
        if (existing.length > 0) {
          skipped++
          continue
        }
        const originalValue =
          r.originalValue === undefined || r.originalValue === ""
            ? null
            : Number(r.originalValue)
        await db.insert(schema.assets).values({
          code: r.code,
          name: r.name,
          category: r.category || null,
          defaultLocation: r.defaultLocation || null,
          purchaseDate: r.purchaseDate || null,
          origin: r.origin || null,
          originalValue: Number.isFinite(originalValue) ? originalValue : null,
          notes: r.notes || null,
          userName: r.userName || null,
          department: r.department || null,
          location: r.location || null,
          usageStatus: r.usageStatus || null,
          qrToken: nanoid(12),
          createdBy: Number(session.sub),
          isEmpty: 0,
        })
        inserted++
      } catch (e) {
        errors.push(`Dòng ${idx + 2}: ${e instanceof Error ? e.message : "lỗi"}`)
      }
    }

    revalidatePath("/assets")
    return { ok: true, data: { inserted, skipped, errors } }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Lỗi không xác định" }
  }
}

export async function redirectToAsset(id: number) {
  redirect(`/assets/${id}`)
}

void BUCKET
void requireAdmin

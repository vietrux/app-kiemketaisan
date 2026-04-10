"use server"

import { z } from "zod"
import { nanoid } from "nanoid"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { eq, and, ne } from "drizzle-orm"
import { db, schema } from "@/lib/db"
import { getSession } from "@/lib/auth/session"
import { AssetSchema } from "@/lib/assets/schema"
import { presignPut, putBuffer, deleteObject, getObjectStream, BUCKET } from "@/lib/storage/s3"
import sharp from "sharp"

async function requireAdmin() {
  const s = await getSession()
  if (!s) throw new Error("Unauthorized")
  if (s.role !== "admin") throw new Error("Forbidden")
  return s
}

export type ActionResult<T = unknown> =
  | { ok: true; data?: T }
  | { ok: false; error: string }

export async function createAssetAction(input: unknown): Promise<ActionResult<{ id: number }>> {
  try {
    await requireAdmin()
    const parsed = AssetSchema.safeParse(input)
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" }
    }
    const d = parsed.data

    // Check duplicate code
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
        code: d.code,
        name: d.name,
        category: d.category || null,
        defaultLocation: d.defaultLocation || null,
        purchaseDate: d.purchaseDate || null,
        originalValue: d.originalValue,
        notes: d.notes || null,
        qrToken,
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
    await requireAdmin()
    const parsed = AssetSchema.safeParse(input)
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" }
    }
    const d = parsed.data

    const existing = await db
      .select({ id: schema.assets.id })
      .from(schema.assets)
      .where(and(eq(schema.assets.code, d.code), ne(schema.assets.id, id)))
      .limit(1)
    if (existing.length > 0) {
      return { ok: false, error: `Mã tài sản "${d.code}" đã tồn tại` }
    }

    await db
      .update(schema.assets)
      .set({
        code: d.code,
        name: d.name,
        category: d.category || null,
        defaultLocation: d.defaultLocation || null,
        purchaseDate: d.purchaseDate || null,
        originalValue: d.originalValue,
        notes: d.notes || null,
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
    await requireAdmin()
    // Collect image keys to clean up from storage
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

const PresignSchema = z.object({
  assetId: z.number().int().positive(),
  filename: z.string().min(1),
  contentType: z.string().min(1),
  sizeBytes: z.number().int().positive().max(25 * 1024 * 1024), // 25 MB hard cap
})

export async function requestAssetImageUpload(input: unknown): Promise<
  ActionResult<{ key: string; uploadUrl: string }>
> {
  try {
    await requireAdmin()
    const p = PresignSchema.safeParse(input)
    if (!p.success) {
      return { ok: false, error: "Dữ liệu upload không hợp lệ" }
    }
    const { assetId, filename, contentType } = p.data
    if (!contentType.startsWith("image/")) {
      return { ok: false, error: "Chỉ hỗ trợ hình ảnh" }
    }
    const asset = await db
      .select({ id: schema.assets.id })
      .from(schema.assets)
      .where(eq(schema.assets.id, assetId))
      .limit(1)
    if (!asset.length) return { ok: false, error: "Không tìm thấy tài sản" }

    const ext = filename.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg"
    const key = `assets/${assetId}/${Date.now()}-${nanoid(8)}.${ext}`
    const uploadUrl = await presignPut(key, contentType, 600)
    return { ok: true, data: { key, uploadUrl } }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Lỗi không xác định" }
  }
}

export async function finalizeAssetImage(input: {
  assetId: number
  key: string
}): Promise<ActionResult<{ id: number }>> {
  try {
    await requireAdmin()
    const { assetId, key } = input
    if (!key.startsWith(`assets/${assetId}/`)) {
      return { ok: false, error: "Đường dẫn không hợp lệ" }
    }

    // Download, resize, re-upload to same key
    const obj = await getObjectStream(key)
    const bodyStream = obj.Body as ReadableStream
    if (!bodyStream) return { ok: false, error: "Không tìm thấy file đã upload" }
    const reader = bodyStream.getReader()
    const chunks: Uint8Array[] = []
    // eslint-disable-next-line no-constant-condition
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (value) chunks.push(value)
    }
    const buf = Buffer.concat(chunks.map((c) => Buffer.from(c)))
    const resized = await sharp(buf, { failOn: "none" })
      .rotate()
      .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80, mozjpeg: true })
      .toBuffer()

    // Replace the key with resized jpeg (keep same key for simplicity)
    await putBuffer(key, resized, "image/jpeg")

    // Find next sort order
    const existing = await db
      .select({ id: schema.assetImages.id })
      .from(schema.assetImages)
      .where(eq(schema.assetImages.assetId, assetId))
    const sortOrder = existing.length
    const ins = await db
      .insert(schema.assetImages)
      .values({
        assetId,
        objectKey: key,
        kind: "original",
        sortOrder,
      })
      .returning({ id: schema.assetImages.id })

    revalidatePath(`/assets/${assetId}`)
    return { ok: true, data: { id: ins[0].id } }
  } catch (e) {
    console.error(e)
    return { ok: false, error: e instanceof Error ? e.message : "Lỗi xử lý ảnh" }
  }
}

export async function deleteAssetImage(imageId: number): Promise<ActionResult> {
  try {
    await requireAdmin()
    const row = await db
      .select()
      .from(schema.assetImages)
      .where(eq(schema.assetImages.id, imageId))
      .limit(1)
    if (!row.length) return { ok: false, error: "Không tìm thấy ảnh" }
    const img = row[0]
    await db.delete(schema.assetImages).where(eq(schema.assetImages.id, imageId))
    await deleteObject(img.objectKey).catch(() => {})
    revalidatePath(`/assets/${img.assetId}`)
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Lỗi không xác định" }
  }
}

// CSV import (papaparse handled on client; we accept parsed rows here)
const CsvRowSchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  category: z.string().optional(),
  defaultLocation: z.string().optional(),
  purchaseDate: z.string().optional(),
  originalValue: z.union([z.string(), z.number()]).optional(),
  notes: z.string().optional(),
})
const CsvPayloadSchema = z.object({
  rows: z.array(CsvRowSchema).min(1).max(5000),
})

export async function importAssetsCsv(input: unknown): Promise<
  ActionResult<{ inserted: number; skipped: number; errors: string[] }>
> {
  try {
    await requireAdmin()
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
          originalValue: Number.isFinite(originalValue) ? originalValue : null,
          notes: r.notes || null,
          qrToken: nanoid(12),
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

// Suppress eslint unused BUCKET if tree-shakes
void BUCKET

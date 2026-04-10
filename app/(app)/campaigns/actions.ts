"use server"

import { z } from "zod"
import { revalidatePath } from "next/cache"
import { redirect } from "next/navigation"
import { db, schema } from "@/lib/db"
import { and, eq, inArray, like } from "drizzle-orm"
import { getSession } from "@/lib/auth/session"

async function requireAdmin() {
  const s = await getSession()
  if (!s) throw new Error("Unauthorized")
  if (s.role !== "admin") throw new Error("Forbidden")
  return s
}

export type ActionResult<T = unknown> =
  | { ok: true; data?: T }
  | { ok: false; error: string }

const CampaignSchema = z.object({
  name: z.string().min(1, "Tên không được trống").max(255),
  description: z.string().max(1000).optional().or(z.literal("")),
  startDate: z.string().optional().or(z.literal("")),
  endDate: z.string().optional().or(z.literal("")),
  scopeMode: z.enum(["all", "category", "ids"]),
  scopeCategory: z.string().optional().or(z.literal("")),
  scopeIds: z.array(z.number().int().positive()).optional(),
})

export async function createCampaignAction(input: unknown): Promise<
  ActionResult<{ id: number }>
> {
  try {
    const session = await requireAdmin()
    const parsed = CampaignSchema.safeParse(input)
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" }
    }
    const d = parsed.data

    const inserted = await db
      .insert(schema.campaigns)
      .values({
        name: d.name,
        description: d.description || null,
        startDate: d.startDate || null,
        endDate: d.endDate || null,
        status: "draft",
        createdBy: Number(session.sub),
      })
      .returning({ id: schema.campaigns.id })
    const campaignId = inserted[0].id

    // Resolve scope -> asset ids
    let assetIds: number[] = []
    if (d.scopeMode === "all") {
      const rows = await db.select({ id: schema.assets.id }).from(schema.assets)
      assetIds = rows.map((r) => r.id)
    } else if (d.scopeMode === "category") {
      const cat = d.scopeCategory || ""
      const rows = await db
        .select({ id: schema.assets.id })
        .from(schema.assets)
        .where(like(schema.assets.category, `%${cat}%`))
      assetIds = rows.map((r) => r.id)
    } else {
      assetIds = d.scopeIds ?? []
    }

    if (assetIds.length > 0) {
      const BATCH = 500
      for (let i = 0; i < assetIds.length; i += BATCH) {
        const chunk = assetIds.slice(i, i + BATCH)
        await db
          .insert(schema.campaignScopes)
          .values(chunk.map((aid) => ({ campaignId, assetId: aid })))
      }
    }

    revalidatePath("/campaigns")
    return { ok: true, data: { id: campaignId } }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Lỗi không xác định" }
  }
}

export async function updateCampaignStatus(
  id: number,
  status: "draft" | "active" | "closed"
): Promise<ActionResult> {
  try {
    await requireAdmin()
    await db
      .update(schema.campaigns)
      .set({ status })
      .where(eq(schema.campaigns.id, id))
    revalidatePath("/campaigns")
    revalidatePath(`/campaigns/${id}`)
    revalidatePath("/dashboard")
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Lỗi" }
  }
}

export async function deleteCampaignAction(id: number): Promise<ActionResult> {
  try {
    await requireAdmin()
    await db.delete(schema.campaigns).where(eq(schema.campaigns.id, id))
    revalidatePath("/campaigns")
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Lỗi" }
  }
}

// Inventory check
const CheckSchema = z.object({
  qrToken: z.string().min(1),
  actualLocation: z.string().max(255).optional().or(z.literal("")),
  condition: z.enum(["good", "damaged", "missing", "needs_repair"]),
  notes: z.string().max(2000).optional().or(z.literal("")),
  imageKeys: z.array(z.string()).optional(),
  override: z.boolean().optional(),
})

export async function submitInventoryCheck(input: unknown): Promise<
  ActionResult<{ checkId: number; alreadyExists?: boolean }>
> {
  try {
    const session = await getSession()
    if (!session) return { ok: false, error: "Chưa đăng nhập" }

    const parsed = CheckSchema.safeParse(input)
    if (!parsed.success) {
      return { ok: false, error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" }
    }
    const d = parsed.data

    // Find asset
    const assetRows = await db
      .select()
      .from(schema.assets)
      .where(eq(schema.assets.qrToken, d.qrToken))
      .limit(1)
    if (!assetRows.length) return { ok: false, error: "Không tìm thấy tài sản" }
    const asset = assetRows[0]

    // Find active campaign for this asset
    const scopeRows = await db
      .select({ campaign: schema.campaigns })
      .from(schema.campaignScopes)
      .innerJoin(
        schema.campaigns,
        eq(schema.campaigns.id, schema.campaignScopes.campaignId)
      )
      .where(
        and(
          eq(schema.campaignScopes.assetId, asset.id),
          eq(schema.campaigns.status, "active")
        )
      )
      .limit(1)
    const campaign = scopeRows[0]?.campaign
    if (!campaign) {
      return { ok: false, error: "Không có đợt kiểm kê nào đang hoạt động cho tài sản này" }
    }

    // Existing check?
    const existing = await db
      .select()
      .from(schema.inventoryChecks)
      .where(
        and(
          eq(schema.inventoryChecks.campaignId, campaign.id),
          eq(schema.inventoryChecks.assetId, asset.id)
        )
      )
      .limit(1)

    if (existing.length > 0 && !d.override) {
      return {
        ok: false,
        error: "Tài sản này đã được kiểm kê trong đợt. Chỉ quản trị viên mới có thể ghi đè.",
      }
    }

    if (existing.length > 0 && d.override) {
      if (session.role !== "admin") {
        return { ok: false, error: "Bạn không có quyền ghi đè" }
      }
      // Delete existing check images too
      const oldImgs = await db
        .select()
        .from(schema.checkImages)
        .where(eq(schema.checkImages.checkId, existing[0].id))
      await db
        .delete(schema.inventoryChecks)
        .where(eq(schema.inventoryChecks.id, existing[0].id))
      // note: check_images cascade on fk
      void oldImgs
    }

    const inserted = await db
      .insert(schema.inventoryChecks)
      .values({
        campaignId: campaign.id,
        assetId: asset.id,
        inspectorId: Number(session.sub),
        actualLocation: d.actualLocation || null,
        condition: d.condition,
        notes: d.notes || null,
      })
      .returning({ id: schema.inventoryChecks.id })
    const checkId = inserted[0].id

    if (d.imageKeys && d.imageKeys.length) {
      const validKeys = d.imageKeys.filter((k) =>
        k.startsWith(`checks/${asset.id}/`)
      )
      if (validKeys.length) {
        await db.insert(schema.checkImages).values(
          validKeys.map((k) => ({ checkId, objectKey: k }))
        )
      }
    }

    revalidatePath(`/a/${d.qrToken}`)
    revalidatePath(`/campaigns/${campaign.id}`)
    revalidatePath("/dashboard")
    return { ok: true, data: { checkId } }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Lỗi không xác định" }
  }
}

// Presign for check images (mod-allowed)
import { presignPut, putBuffer, getObjectStream } from "@/lib/storage/s3"
import { nanoid } from "nanoid"
import sharp from "sharp"

const CheckPresignSchema = z.object({
  qrToken: z.string().min(1),
  filename: z.string().min(1),
  contentType: z.string().min(1),
})

export async function requestCheckImageUpload(
  input: unknown
): Promise<ActionResult<{ key: string; uploadUrl: string }>> {
  try {
    const s = await getSession()
    if (!s) return { ok: false, error: "Chưa đăng nhập" }
    const p = CheckPresignSchema.safeParse(input)
    if (!p.success) return { ok: false, error: "Dữ liệu không hợp lệ" }
    if (!p.data.contentType.startsWith("image/")) {
      return { ok: false, error: "Chỉ hỗ trợ ảnh" }
    }
    const asset = await db
      .select({ id: schema.assets.id })
      .from(schema.assets)
      .where(eq(schema.assets.qrToken, p.data.qrToken))
      .limit(1)
    if (!asset.length) return { ok: false, error: "Không tìm thấy tài sản" }
    const ext =
      p.data.filename.split(".").pop()?.toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg"
    const key = `checks/${asset[0].id}/${Date.now()}-${nanoid(8)}.${ext}`
    const uploadUrl = await presignPut(key, p.data.contentType, 600)
    return { ok: true, data: { key, uploadUrl } }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Lỗi" }
  }
}

export async function finalizeCheckImage(key: string): Promise<ActionResult> {
  try {
    const s = await getSession()
    if (!s) return { ok: false, error: "Chưa đăng nhập" }
    if (!key.startsWith("checks/")) return { ok: false, error: "Key không hợp lệ" }
    const obj = await getObjectStream(key)
    const body = obj.Body as ReadableStream | null
    if (!body) return { ok: false, error: "Không tìm thấy file upload" }
    const reader = body.getReader()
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
    await putBuffer(key, resized, "image/jpeg")
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Lỗi xử lý ảnh" }
  }
}

// Fetch assets for manual scope selector (admin only)
export async function searchAssetsForScope(q: string): Promise<
  { id: number; code: string; name: string; category: string | null }[]
> {
  await requireAdmin()
  const s = q.trim()
  const rows = await db
    .select({
      id: schema.assets.id,
      code: schema.assets.code,
      name: schema.assets.name,
      category: schema.assets.category,
    })
    .from(schema.assets)
    .where(
      s
        ? like(schema.assets.code, `%${s}%`)
        : undefined
    )
    .limit(50)
  return rows
}

// helper for redirect after create
export async function afterCreateCampaign(id: number) {
  redirect(`/campaigns/${id}`)
}

void inArray

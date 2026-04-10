import { NextRequest, NextResponse } from "next/server"
import { nanoid } from "nanoid"
import { eq } from "drizzle-orm"
import sharp from "sharp"
import { getSession } from "@/lib/auth/session"
import { db, schema } from "@/lib/db"
import { putBuffer } from "@/lib/storage/s3"
import { revalidatePath } from "next/cache"

export const runtime = "nodejs"
// Next.js default body limit for route handlers is 1MB when using req.formData();
// we'll stream via arrayBuffer() which is fine for images up to ~25MB.

export async function POST(req: NextRequest) {
  const session = await getSession()
  if (!session) return NextResponse.json({ ok: false, error: "Chưa đăng nhập" }, { status: 401 })
  // Both admin and mod (kiểm kê viên) may upload asset images
  if (session.role !== "admin" && session.role !== "mod") {
    return NextResponse.json({ ok: false, error: "Không có quyền" }, { status: 403 })
  }

  const form = await req.formData()
  const assetIdRaw = form.get("assetId")
  const file = form.get("file")
  const assetId = Number(assetIdRaw)
  if (!Number.isFinite(assetId) || assetId <= 0) {
    return NextResponse.json({ ok: false, error: "assetId không hợp lệ" }, { status: 400 })
  }
  if (!(file instanceof File)) {
    return NextResponse.json({ ok: false, error: "Thiếu file" }, { status: 400 })
  }
  if (!file.type.startsWith("image/")) {
    return NextResponse.json({ ok: false, error: "Chỉ hỗ trợ hình ảnh" }, { status: 400 })
  }
  if (file.size > 25 * 1024 * 1024) {
    return NextResponse.json({ ok: false, error: "File quá lớn (tối đa 25MB)" }, { status: 400 })
  }

  const asset = await db
    .select({ id: schema.assets.id })
    .from(schema.assets)
    .where(eq(schema.assets.id, assetId))
    .limit(1)
  if (!asset.length) {
    return NextResponse.json({ ok: false, error: "Không tìm thấy tài sản" }, { status: 404 })
  }

  const buf = Buffer.from(await file.arrayBuffer())
  const resized = await sharp(buf, { failOn: "none" })
    .rotate()
    .resize({ width: 1600, height: 1600, fit: "inside", withoutEnlargement: true })
    .jpeg({ quality: 80, mozjpeg: true })
    .toBuffer()

  const key = `assets/${assetId}/${Date.now()}-${nanoid(8)}.jpg`
  await putBuffer(key, resized, "image/jpeg")

  const existing = await db
    .select({ id: schema.assetImages.id })
    .from(schema.assetImages)
    .where(eq(schema.assetImages.assetId, assetId))
  const sortOrder = existing.length

  const ins = await db
    .insert(schema.assetImages)
    .values({ assetId, objectKey: key, kind: "original", sortOrder })
    .returning({ id: schema.assetImages.id })

  revalidatePath(`/assets/${assetId}`)
  return NextResponse.json({ ok: true, data: { id: ins[0].id, objectKey: key, sortOrder } })
}

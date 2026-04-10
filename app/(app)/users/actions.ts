"use server"

import { z } from "zod"
import bcrypt from "bcryptjs"
import { revalidatePath } from "next/cache"
import { db, schema } from "@/lib/db"
import { eq, ne, and } from "drizzle-orm"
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

const CreateSchema = z.object({
  name: z.string().min(1).max(100),
  role: z.enum(["admin", "mod"]),
  pin: z.string().regex(/^\d{4,6}$/, "PIN phải là 4-6 chữ số"),
})

export async function createUserAction(input: unknown): Promise<ActionResult> {
  try {
    await requireAdmin()
    const p = CreateSchema.safeParse(input)
    if (!p.success)
      return { ok: false, error: p.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" }
    const d = p.data
    const existing = await db
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.name, d.name))
      .limit(1)
    if (existing.length) return { ok: false, error: "Tên người dùng đã tồn tại" }
    // Prevent PIN collision within same role (since login looks up by role+PIN)
    const sameRole = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.role, d.role))
    for (const u of sameRole) {
      if (await bcrypt.compare(d.pin, u.pinHash)) {
        return { ok: false, error: "PIN này đã dùng bởi người khác cùng vai trò" }
      }
    }
    const pinHash = await bcrypt.hash(d.pin, 10)
    await db.insert(schema.users).values({ name: d.name, role: d.role, pinHash })
    revalidatePath("/users")
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Lỗi" }
  }
}

const ResetSchema = z.object({
  id: z.number().int().positive(),
  pin: z.string().regex(/^\d{4,6}$/, "PIN phải là 4-6 chữ số"),
})

export async function resetUserPin(input: unknown): Promise<ActionResult> {
  try {
    await requireAdmin()
    const p = ResetSchema.safeParse(input)
    if (!p.success)
      return { ok: false, error: p.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" }
    const user = await db
      .select()
      .from(schema.users)
      .where(eq(schema.users.id, p.data.id))
      .limit(1)
    if (!user.length) return { ok: false, error: "Không tìm thấy" }
    // PIN collision check (same role, different user)
    const sameRole = await db
      .select()
      .from(schema.users)
      .where(
        and(eq(schema.users.role, user[0].role), ne(schema.users.id, p.data.id))
      )
    for (const u of sameRole) {
      if (await bcrypt.compare(p.data.pin, u.pinHash)) {
        return { ok: false, error: "PIN này đã dùng bởi người khác cùng vai trò" }
      }
    }
    const pinHash = await bcrypt.hash(p.data.pin, 10)
    await db
      .update(schema.users)
      .set({ pinHash })
      .where(eq(schema.users.id, p.data.id))
    revalidatePath("/users")
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Lỗi" }
  }
}

export async function deleteUserAction(id: number): Promise<ActionResult> {
  try {
    const session = await requireAdmin()
    if (Number(session.sub) === id) {
      return { ok: false, error: "Không thể xoá chính mình" }
    }
    await db.delete(schema.users).where(eq(schema.users.id, id))
    revalidatePath("/users")
    return { ok: true }
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "Lỗi" }
  }
}

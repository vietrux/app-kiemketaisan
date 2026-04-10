"use server"

import { z } from "zod"
import bcrypt from "bcryptjs"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { db, schema } from "@/lib/db"
import { eq } from "drizzle-orm"
import { createSession } from "@/lib/auth/session"
import { isLocked, recordFailure, recordSuccess } from "@/lib/auth/rate-limit"

const LoginSchema = z.object({
  role: z.enum(["admin", "mod"]),
  pin: z.string().regex(/^\d{4,6}$/, "PIN phải là 4-6 chữ số"),
  next: z.string().optional(),
})

export type LoginResult =
  | { ok: true }
  | { ok: false; error: string }

async function getClientIp(): Promise<string> {
  const h = await headers()
  return (
    h.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    h.get("x-real-ip") ||
    "unknown"
  )
}

export async function loginAction(formData: FormData): Promise<LoginResult> {
  const parsed = LoginSchema.safeParse({
    role: formData.get("role"),
    pin: formData.get("pin"),
    next: formData.get("next") || undefined,
  })
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "Dữ liệu không hợp lệ" }
  }

  const ip = await getClientIp()
  const lock = isLocked(ip)
  if (lock.locked) {
    const mins = Math.ceil(lock.retryAfterMs / 60000)
    return { ok: false, error: `Quá nhiều lần sai. Thử lại sau ${mins} phút.` }
  }

  const { role, pin } = parsed.data
  const candidates = await db
    .select()
    .from(schema.users)
    .where(eq(schema.users.role, role))

  let matched: typeof candidates[number] | null = null
  for (const u of candidates) {
    if (await bcrypt.compare(pin, u.pinHash)) {
      matched = u
      break
    }
  }

  if (!matched) {
    const r = recordFailure(ip)
    if (r.locked) {
      return { ok: false, error: "Quá nhiều lần sai. Đã tạm khoá 15 phút." }
    }
    return {
      ok: false,
      error: `Sai PIN. Còn ${r.remaining} lần trước khi bị khoá.`,
    }
  }

  recordSuccess(ip)
  await createSession({
    sub: String(matched.id),
    name: matched.name,
    role: matched.role,
  })

  const nextPath = parsed.data.next && parsed.data.next.startsWith("/") ? parsed.data.next : "/dashboard"
  redirect(nextPath)
}

export async function logoutAction() {
  const { destroySession } = await import("@/lib/auth/session")
  await destroySession()
  redirect("/login")
}

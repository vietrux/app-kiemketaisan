import { NextRequest } from "next/server"
import { getSession } from "@/lib/auth/session"
import { getObjectStream } from "@/lib/storage/s3"

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ key: string[] }> }
) {
  const session = await getSession()
  if (!session) {
    return new Response("Unauthorized", { status: 401 })
  }
  const { key: parts } = await params
  const key = parts.map((p) => decodeURIComponent(p)).join("/")
  try {
    const res = await getObjectStream(key)
    const body = res.Body as ReadableStream | null
    if (!body) return new Response("Not found", { status: 404 })
    return new Response(body as unknown as BodyInit, {
      headers: {
        "Content-Type": res.ContentType || "application/octet-stream",
        "Cache-Control": "private, max-age=300",
      },
    })
  } catch {
    return new Response("Not found", { status: 404 })
  }
}

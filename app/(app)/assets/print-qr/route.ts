import { NextRequest } from "next/server"
import { getSession } from "@/lib/auth/session"
import { db, schema } from "@/lib/db"
import { inArray } from "drizzle-orm"
import { PDFDocument, StandardFonts, rgb } from "pdf-lib"
import QRCode from "qrcode"

// A4 in points
const PAGE_W = 595.28
const PAGE_H = 841.89
const MARGIN = 28
const COLS = 4
const ROWS = 8

export async function GET(req: NextRequest) {
  const session = await getSession()
  if (!session) return new Response("Unauthorized", { status: 401 })

  const idsParam = req.nextUrl.searchParams.get("ids") || ""
  const ids = idsParam
    .split(",")
    .map((s) => Number(s.trim()))
    .filter((n) => Number.isFinite(n) && n > 0)
  if (ids.length === 0) {
    return new Response("No ids provided", { status: 400 })
  }

  const assets = await db
    .select()
    .from(schema.assets)
    .where(inArray(schema.assets.id, ids))

  const baseUrl =
    process.env.APP_BASE_URL || req.nextUrl.origin || "http://localhost:3000"

  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold)

  const cellW = (PAGE_W - MARGIN * 2) / COLS
  const cellH = (PAGE_H - MARGIN * 2) / ROWS
  const perPage = COLS * ROWS

  let page = pdf.addPage([PAGE_W, PAGE_H])
  let idxOnPage = 0

  for (let i = 0; i < assets.length; i++) {
    if (idxOnPage >= perPage) {
      page = pdf.addPage([PAGE_W, PAGE_H])
      idxOnPage = 0
    }
    const a = assets[i]
    const col = idxOnPage % COLS
    const row = Math.floor(idxOnPage / COLS)
    const x = MARGIN + col * cellW
    // pdf-lib origin is bottom-left
    const y = PAGE_H - MARGIN - (row + 1) * cellH

    // Generate QR as PNG data URL then embed
    const url = `${baseUrl}/a/${a.qrToken}`
    const dataUrl = await QRCode.toDataURL(url, {
      margin: 1,
      width: 256,
      errorCorrectionLevel: "M",
    })
    const pngBytes = Buffer.from(dataUrl.split(",")[1], "base64")
    const png = await pdf.embedPng(pngBytes)

    // Layout within cell
    const padding = 6
    const qrSize = Math.min(cellW, cellH) - padding * 2 - 22 // reserve space for text
    const qrX = x + (cellW - qrSize) / 2
    const qrY = y + cellH - padding - qrSize
    page.drawImage(png, { x: qrX, y: qrY, width: qrSize, height: qrSize })

    // Code (bold) and name (regular) — truncate to ASCII safe chars since Helvetica can't render Vietnamese diacritics
    const code = sanitizePdfText(a.code)
    const name = sanitizePdfText(a.name)
    const codeSize = 8
    const nameSize = 7
    const codeWidth = fontBold.widthOfTextAtSize(code, codeSize)
    page.drawText(code, {
      x: x + (cellW - codeWidth) / 2,
      y: y + 14,
      font: fontBold,
      size: codeSize,
      color: rgb(0, 0, 0),
    })
    const nameTrunc = truncateToWidth(name, font, nameSize, cellW - 8)
    const nameWidth = font.widthOfTextAtSize(nameTrunc, nameSize)
    page.drawText(nameTrunc, {
      x: x + (cellW - nameWidth) / 2,
      y: y + 4,
      font,
      size: nameSize,
      color: rgb(0.3, 0.3, 0.3),
    })

    // Light border
    page.drawRectangle({
      x: x + 1,
      y: y + 1,
      width: cellW - 2,
      height: cellH - 2,
      borderColor: rgb(0.85, 0.85, 0.85),
      borderWidth: 0.5,
    })

    idxOnPage++
  }

  const bytes = await pdf.save()
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="qr-labels.pdf"`,
    },
  })
}

// Strip Vietnamese diacritics so Helvetica can render (Latin-1 only)
function sanitizePdfText(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
}

function truncateToWidth(
  text: string,
  font: { widthOfTextAtSize: (t: string, s: number) => number },
  size: number,
  maxWidth: number
): string {
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return text
  let t = text
  while (t.length > 1 && font.widthOfTextAtSize(t + "…", size) > maxWidth) {
    t = t.slice(0, -1)
  }
  return t + "…"
}


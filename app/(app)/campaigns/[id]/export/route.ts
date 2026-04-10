import { NextRequest } from "next/server"
import { getSession } from "@/lib/auth/session"
import { db, schema } from "@/lib/db"
import { eq, desc, notInArray } from "drizzle-orm"
import ExcelJS from "exceljs"
import { format } from "date-fns"

const CONDITION_LABEL: Record<string, string> = {
  good: "Tốt",
  damaged: "Hư hỏng",
  missing: "Mất",
  needs_repair: "Cần sửa",
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getSession()
  if (!session) return new Response("Unauthorized", { status: 401 })
  const { id: idStr } = await params
  const id = Number(idStr)
  if (!Number.isFinite(id)) return new Response("Bad id", { status: 400 })

  const campaignRows = await db
    .select()
    .from(schema.campaigns)
    .where(eq(schema.campaigns.id, id))
    .limit(1)
  if (!campaignRows.length) return new Response("Not found", { status: 404 })
  const campaign = campaignRows[0]

  const checked = await db
    .select({
      a: schema.assets,
      chk: schema.inventoryChecks,
      inspector: schema.users,
    })
    .from(schema.inventoryChecks)
    .innerJoin(schema.assets, eq(schema.assets.id, schema.inventoryChecks.assetId))
    .leftJoin(schema.users, eq(schema.users.id, schema.inventoryChecks.inspectorId))
    .where(eq(schema.inventoryChecks.campaignId, id))
    .orderBy(desc(schema.inventoryChecks.checkedAt))

  const checkedIds = checked.map((r) => r.a.id)
  const unchecked = await db
    .select({ a: schema.assets })
    .from(schema.campaignScopes)
    .innerJoin(schema.assets, eq(schema.assets.id, schema.campaignScopes.assetId))
    .where(
      checkedIds.length > 0
        ? notInArray(schema.assets.id, checkedIds)
        : undefined
    )

  const wb = new ExcelJS.Workbook()
  wb.creator = "Lahukiemke"
  wb.created = new Date()

  const sheet = wb.addWorksheet("Kiểm kê", {
    views: [{ state: "frozen", ySplit: 1 }],
  })
  sheet.columns = [
    { header: "Mã", key: "code", width: 14 },
    { header: "Tên", key: "name", width: 32 },
    { header: "Nhóm", key: "category", width: 16 },
    { header: "Vị trí gốc", key: "defaultLocation", width: 20 },
    { header: "Vị trí thực tế", key: "actualLocation", width: 20 },
    { header: "Tình trạng", key: "condition", width: 14 },
    { header: "Ghi chú", key: "notes", width: 30 },
    { header: "Người kiểm", key: "inspector", width: 18 },
    { header: "Thời gian", key: "checkedAt", width: 18 },
  ]
  sheet.getRow(1).font = { bold: true }
  sheet.getRow(1).fill = {
    type: "pattern",
    pattern: "solid",
    fgColor: { argb: "FFE5E7EB" },
  }

  for (const r of checked) {
    sheet.addRow({
      code: r.a.code,
      name: r.a.name,
      category: r.a.category || "",
      defaultLocation: r.a.defaultLocation || "",
      actualLocation: r.chk.actualLocation || "",
      condition: CONDITION_LABEL[r.chk.condition] ?? r.chk.condition,
      notes: r.chk.notes || "",
      inspector: r.inspector?.name || "",
      checkedAt: format(r.chk.checkedAt, "dd/MM/yyyy HH:mm"),
    })
  }
  for (const r of unchecked) {
    sheet.addRow({
      code: r.a.code,
      name: r.a.name,
      category: r.a.category || "",
      defaultLocation: r.a.defaultLocation || "",
      actualLocation: "",
      condition: "CHƯA KIỂM",
      notes: "",
      inspector: "",
      checkedAt: "",
    })
  }

  const buf = await wb.xlsx.writeBuffer()
  const safeName = campaign.name.replace(/[^\w\-_. ]+/g, "_")
  return new Response(buf as ArrayBuffer, {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="kiem-ke-${safeName}-${campaign.id}.xlsx"`,
    },
  })
}

import { db, schema } from "@/lib/db"
import { eq, desc } from "drizzle-orm"
import { notFound } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { getSession } from "@/lib/auth/session"
import { Pencil, QrCode } from "lucide-react"
import { AssetImages } from "./images"
import { CheckHistory } from "./check-history"
import { DeleteAssetButton } from "./delete-button"

export default async function AssetDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id: idStr } = await params
  const id = Number(idStr)
  if (!Number.isFinite(id)) return notFound()

  const rows = await db
    .select()
    .from(schema.assets)
    .where(eq(schema.assets.id, id))
    .limit(1)
  if (!rows.length) return notFound()
  const asset = rows[0]

  const images = await db
    .select()
    .from(schema.assetImages)
    .where(eq(schema.assetImages.assetId, id))
    .orderBy(desc(schema.assetImages.sortOrder))

  const checks = await db
    .select({
      check: schema.inventoryChecks,
      inspector: schema.users,
      campaign: schema.campaigns,
    })
    .from(schema.inventoryChecks)
    .leftJoin(schema.users, eq(schema.users.id, schema.inventoryChecks.inspectorId))
    .leftJoin(schema.campaigns, eq(schema.campaigns.id, schema.inventoryChecks.campaignId))
    .where(eq(schema.inventoryChecks.assetId, id))
    .orderBy(desc(schema.inventoryChecks.checkedAt))

  const session = await getSession()
  const isAdmin = session?.role === "admin"
  const isMod = session?.role === "mod"
  const isOwner = session ? asset.createdBy === Number(session.sub) : false
  const canEdit = isAdmin || (isMod && isOwner)
  const canDelete = isAdmin || (isMod && isOwner)

  return (
    <div className="p-6 space-y-6 max-w-5xl">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <div className="text-xs font-mono text-muted-foreground mb-1">
            {asset.code}
          </div>
          <h1 className="text-2xl font-bold">{asset.name}</h1>
          <div className="flex items-center gap-2 mt-2">
            {asset.category && <Badge variant="secondary">{asset.category}</Badge>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline">
            <Link href={`/assets/print-qr?ids=${asset.id}`}>
              <QrCode className="h-4 w-4 mr-1" />
              In QR
            </Link>
          </Button>
          {canEdit && (
            <Button asChild>
              <Link href={`/assets/${asset.id}/edit`}>
                <Pencil className="h-4 w-4 mr-1" />
                Sửa
              </Link>
            </Button>
          )}
          {canDelete && <DeleteAssetButton id={asset.id} name={asset.name} />}
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Thông tin</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <Row k="Người sử dụng" v={asset.userName} />
            <Row k="Phòng ban" v={asset.department} />
            <Row k="Vị trí" v={asset.location} />
            <Row k="Tình trạng sử dụng" v={asset.usageStatus} />
            <Row k="Vị trí chi tiết" v={asset.defaultLocation} />
            <Row k="Ngày nhập" v={asset.purchaseDate} />
            <Row k="Xuất xứ" v={asset.origin} />
            <Row
              k="Giá cả"
              v={
                asset.originalValue != null
                  ? asset.originalValue.toLocaleString("vi-VN") + " ₫"
                  : null
              }
            />
            <Row k="QR Token" v={asset.qrToken} mono />
            <Row k="Ghi chú" v={asset.notes} />
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Liên kết kiểm kê</CardTitle>
          </CardHeader>
          <CardContent className="text-sm space-y-2">
            <Link
              className="text-primary hover:underline break-all"
              href={`/a/${asset.qrToken}`}
            >
              /a/{asset.qrToken}
            </Link>
            <p className="text-xs text-muted-foreground">
              Quét mã QR sẽ mở trang này (cần đăng nhập).
            </p>
          </CardContent>
        </Card>
      </div>

      <AssetImages assetId={asset.id} initial={images} isAdmin={canEdit} />

      <CheckHistory checks={checks} />
    </div>
  )
}

function Row({
  k,
  v,
  mono,
}: {
  k: string
  v?: string | null
  mono?: boolean
}) {
  return (
    <div className="grid grid-cols-[140px_1fr] gap-2">
      <div className="text-muted-foreground">{k}</div>
      <div className={mono ? "font-mono text-xs break-all" : ""}>
        {v || <span className="text-muted-foreground">—</span>}
      </div>
    </div>
  )
}

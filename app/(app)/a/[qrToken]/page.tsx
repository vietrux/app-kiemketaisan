import { db, schema } from "@/lib/db"
import { eq, and } from "drizzle-orm"
import { notFound } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import Image from "next/image"
import { ClipboardCheck, CheckCircle2 } from "lucide-react"

export default async function QrLanding({
  params,
}: {
  params: Promise<{ qrToken: string }>
}) {
  const { qrToken } = await params
  const rows = await db
    .select()
    .from(schema.assets)
    .where(eq(schema.assets.qrToken, qrToken))
    .limit(1)
  if (!rows.length) return notFound()
  const asset = rows[0]

  const images = await db
    .select()
    .from(schema.assetImages)
    .where(eq(schema.assetImages.assetId, asset.id))
    .limit(6)

  // Find active campaign scoping this asset
  const activeScopes = await db
    .select({
      campaign: schema.campaigns,
    })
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
  const activeCampaign = activeScopes[0]?.campaign

  // Check if already checked in this campaign
  let alreadyChecked: typeof schema.inventoryChecks.$inferSelect | null = null
  let inspectorName: string | null = null
  if (activeCampaign) {
    const existingCheck = await db
      .select({
        chk: schema.inventoryChecks,
        inspector: schema.users,
      })
      .from(schema.inventoryChecks)
      .leftJoin(
        schema.users,
        eq(schema.users.id, schema.inventoryChecks.inspectorId)
      )
      .where(
        and(
          eq(schema.inventoryChecks.campaignId, activeCampaign.id),
          eq(schema.inventoryChecks.assetId, asset.id)
        )
      )
      .limit(1)
    if (existingCheck.length) {
      alreadyChecked = existingCheck[0].chk
      inspectorName = existingCheck[0].inspector?.name ?? null
    }
  }

  return (
    <div className="p-4 sm:p-6 max-w-xl mx-auto space-y-5">
      <div className="text-xs font-mono text-muted-foreground">{asset.code}</div>
      <h1 className="text-2xl font-bold">{asset.name}</h1>
      <div className="flex items-center gap-2 flex-wrap">
        {asset.category && <Badge variant="secondary">{asset.category}</Badge>}
        {asset.defaultLocation && (
          <Badge variant="outline">{asset.defaultLocation}</Badge>
        )}
      </div>

      {images.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {images.map((img) => (
            <div
              key={img.id}
              className="aspect-square rounded-md overflow-hidden border bg-muted"
            >
              <Image
                src={`/api/img/${img.objectKey}`}
                alt=""
                width={300}
                height={300}
                unoptimized
                className="object-cover w-full h-full"
              />
            </div>
          ))}
        </div>
      )}

      {activeCampaign ? (
        alreadyChecked ? (
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-600" />
                Đã kiểm kê
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p>
                Đợt: <span className="font-medium">{activeCampaign.name}</span>
              </p>
              <p className="text-muted-foreground">
                Người kiểm: {inspectorName ?? "—"}
              </p>
              <Button asChild variant="outline" className="w-full mt-3">
                <Link href={`/a/${qrToken}/check`}>Kiểm kê lại (ghi đè)</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle className="text-base">
                Đợt đang hoạt động: {activeCampaign.name}
              </CardTitle>
            </CardHeader>
            <CardContent>
              <Button asChild size="lg" className="w-full">
                <Link href={`/a/${qrToken}/check`}>
                  <ClipboardCheck className="h-5 w-5 mr-2" />
                  Kiểm kê ngay
                </Link>
              </Button>
            </CardContent>
          </Card>
        )
      ) : (
        <Card>
          <CardContent className="py-6 text-center text-muted-foreground text-sm">
            Không có đợt kiểm kê nào đang hoạt động cho tài sản này.
          </CardContent>
        </Card>
      )}

      <div className="text-center">
        <Link
          href={`/assets/${asset.id}`}
          className="text-sm text-muted-foreground hover:underline"
        >
          Xem chi tiết tài sản
        </Link>
      </div>
    </div>
  )
}

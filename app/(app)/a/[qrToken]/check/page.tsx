import { db, schema } from "@/lib/db"
import { and, eq } from "drizzle-orm"
import { notFound } from "next/navigation"
import { CheckForm } from "./check-form"
import { Card, CardContent } from "@/components/ui/card"
import { getSession } from "@/lib/auth/session"

export default async function CheckPage({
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
  const session = await getSession()
  const isAdmin = session?.role === "admin"

  const scopeRows = await db
    .select({ c: schema.campaigns })
    .from(schema.campaignScopes)
    .innerJoin(schema.campaigns, eq(schema.campaigns.id, schema.campaignScopes.campaignId))
    .where(
      and(
        eq(schema.campaignScopes.assetId, asset.id),
        eq(schema.campaigns.status, "active")
      )
    )
    .limit(1)
  const activeCampaign = scopeRows[0]?.c

  if (!activeCampaign) {
    return (
      <div className="p-4 max-w-xl mx-auto">
        <Card>
          <CardContent className="py-8 text-center text-sm text-muted-foreground">
            Không có đợt kiểm kê nào đang hoạt động cho tài sản này.
          </CardContent>
        </Card>
      </div>
    )
  }

  // Has existing check?
  const existing = await db
    .select()
    .from(schema.inventoryChecks)
    .where(
      and(
        eq(schema.inventoryChecks.campaignId, activeCampaign.id),
        eq(schema.inventoryChecks.assetId, asset.id)
      )
    )
    .limit(1)
  const alreadyChecked = existing.length > 0

  return (
    <div className="p-4 sm:p-6 max-w-xl mx-auto space-y-4">
      <div>
        <div className="text-xs font-mono text-muted-foreground">{asset.code}</div>
        <h1 className="text-xl font-bold">{asset.name}</h1>
        <div className="text-sm text-muted-foreground mt-1">
          Đợt: {activeCampaign.name}
        </div>
        {asset.defaultLocation && (
          <div className="text-sm text-muted-foreground">
            Vị trí gốc: {asset.defaultLocation}
          </div>
        )}
      </div>
      <CheckForm
        qrToken={qrToken}
        defaultLocation={asset.defaultLocation || ""}
        alreadyChecked={alreadyChecked}
        canOverride={isAdmin}
      />
    </div>
  )
}

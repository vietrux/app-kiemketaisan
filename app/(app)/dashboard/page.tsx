import { db, schema } from "@/lib/db"
import { eq, sql } from "drizzle-orm"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Progress } from "@/components/ui/progress"
import Link from "next/link"
import { Button } from "@/components/ui/button"

export default async function DashboardPage() {
  const [assetsCount] = await db
    .select({ c: sql<number>`count(*)` })
    .from(schema.assets)
  const [campaignsCount] = await db
    .select({ c: sql<number>`count(*)` })
    .from(schema.campaigns)
  const [usersCount] = await db
    .select({ c: sql<number>`count(*)` })
    .from(schema.users)

  const active = await db
    .select()
    .from(schema.campaigns)
    .where(eq(schema.campaigns.status, "active"))
    .limit(5)

  const activeWithProgress = await Promise.all(
    active.map(async (c) => {
      const [scope] = await db
        .select({ c: sql<number>`count(*)` })
        .from(schema.campaignScopes)
        .where(eq(schema.campaignScopes.campaignId, c.id))
      const [checked] = await db
        .select({ c: sql<number>`count(*)` })
        .from(schema.inventoryChecks)
        .where(eq(schema.inventoryChecks.campaignId, c.id))
      const total = scope?.c ?? 0
      const done = checked?.c ?? 0
      return { ...c, total, done, pct: total ? Math.round((done / total) * 100) : 0 }
    })
  )

  return (
    <div className="p-6 space-y-6 max-w-6xl">
      <div>
        <h1 className="text-2xl font-bold">Tổng quan</h1>
        <p className="text-muted-foreground text-sm">
          Thông tin chung về hệ thống kiểm kê
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground font-medium">
              Tổng tài sản
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{assetsCount?.c ?? 0}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground font-medium">
              Đợt kiểm kê
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{campaignsCount?.c ?? 0}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground font-medium">
              Người dùng
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{usersCount?.c ?? 0}</div>
          </CardContent>
        </Card>
      </div>

      <div>
        <h2 className="text-lg font-semibold mb-3">Đợt kiểm kê đang mở</h2>
        {activeWithProgress.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-muted-foreground">
              <p>Chưa có đợt kiểm kê nào đang hoạt động.</p>
              <Button asChild variant="outline" className="mt-4">
                <Link href="/campaigns">Xem danh sách đợt</Link>
              </Button>
            </CardContent>
          </Card>
        ) : (
          <div className="grid gap-3">
            {activeWithProgress.map((c) => (
              <Card key={c.id}>
                <CardContent className="pt-6">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <Link
                        href={`/campaigns/${c.id}`}
                        className="font-semibold hover:underline"
                      >
                        {c.name}
                      </Link>
                      {c.description && (
                        <p className="text-xs text-muted-foreground">
                          {c.description}
                        </p>
                      )}
                    </div>
                    <div className="text-sm text-muted-foreground">
                      {c.done}/{c.total}
                    </div>
                  </div>
                  <Progress value={c.pct} />
                  <div className="text-xs text-muted-foreground mt-1">
                    {c.pct}% hoàn thành
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

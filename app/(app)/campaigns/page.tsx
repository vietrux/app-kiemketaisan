import Link from "next/link"
import { db, schema } from "@/lib/db"
import { desc, eq, sql } from "drizzle-orm"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Plus } from "lucide-react"
import { getSession } from "@/lib/auth/session"

const STATUS_LABEL = {
  draft: "Nháp",
  active: "Đang chạy",
  closed: "Đã đóng",
} as const
const STATUS_VARIANT: Record<
  "draft" | "active" | "closed",
  "default" | "secondary" | "outline"
> = {
  draft: "outline",
  active: "default",
  closed: "secondary",
}

export default async function CampaignsPage() {
  const session = await getSession()
  const isAdmin = session?.role === "admin"

  const rows = await db
    .select()
    .from(schema.campaigns)
    .orderBy(desc(schema.campaigns.createdAt))

  const withProgress = await Promise.all(
    rows.map(async (c) => {
      const [scope] = await db
        .select({ c: sql<number>`count(*)` })
        .from(schema.campaignScopes)
        .where(eq(schema.campaignScopes.campaignId, c.id))
      const [done] = await db
        .select({ c: sql<number>`count(*)` })
        .from(schema.inventoryChecks)
        .where(eq(schema.inventoryChecks.campaignId, c.id))
      const total = scope?.c ?? 0
      const doneN = done?.c ?? 0
      return { ...c, total, done: doneN, pct: total ? Math.round((doneN / total) * 100) : 0 }
    })
  )

  return (
    <div className="p-6 space-y-5 max-w-5xl">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Đợt kiểm kê</h1>
          <p className="text-muted-foreground text-sm">
            Tổng cộng {rows.length} đợt
          </p>
        </div>
        {isAdmin && (
          <Button asChild>
            <Link href="/campaigns/new">
              <Plus className="h-4 w-4 mr-1" />
              Tạo đợt mới
            </Link>
          </Button>
        )}
      </div>

      {withProgress.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            Chưa có đợt kiểm kê nào.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-3">
          {withProgress.map((c) => (
            <Link
              key={c.id}
              href={`/campaigns/${c.id}`}
              className="block rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <Card className="transition-colors hover:bg-accent/40 hover:border-primary/40 cursor-pointer">
                <CardContent className="pt-6">
                  <div className="flex items-start justify-between mb-2 gap-3 flex-wrap">
                    <div>
                      <div className="font-semibold">{c.name}</div>
                      {c.description && (
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {c.description}
                        </p>
                      )}
                    </div>
                    <Badge variant={STATUS_VARIANT[c.status]}>
                      {STATUS_LABEL[c.status]}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-3 mt-2">
                    <Progress value={c.pct} className="flex-1" />
                    <div className="text-xs text-muted-foreground whitespace-nowrap">
                      {c.done}/{c.total} ({c.pct}%)
                    </div>
                  </div>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  )
}

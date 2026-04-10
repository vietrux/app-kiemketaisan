import { db, schema } from "@/lib/db"
import { and, desc, eq, notInArray, sql } from "drizzle-orm"
import { notFound } from "next/navigation"
import Link from "next/link"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table"
import { format } from "date-fns"
import { getSession } from "@/lib/auth/session"
import { StatusControls } from "./status-controls"
import { Download } from "lucide-react"

const STATUS_LABEL = { draft: "Nháp", active: "Đang chạy", closed: "Đã đóng" } as const
const CONDITION_LABEL: Record<string, string> = {
  good: "Tốt",
  damaged: "Hư hỏng",
  missing: "Mất",
  needs_repair: "Cần sửa",
}

export default async function CampaignDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id: idStr } = await params
  const id = Number(idStr)
  if (!Number.isFinite(id)) return notFound()

  const rows = await db
    .select()
    .from(schema.campaigns)
    .where(eq(schema.campaigns.id, id))
    .limit(1)
  if (!rows.length) return notFound()
  const c = rows[0]

  const session = await getSession()
  const isAdmin = session?.role === "admin"

  const [scopeCount] = await db
    .select({ c: sql<number>`count(*)` })
    .from(schema.campaignScopes)
    .where(eq(schema.campaignScopes.campaignId, id))
  const [checkedCount] = await db
    .select({ c: sql<number>`count(*)` })
    .from(schema.inventoryChecks)
    .where(eq(schema.inventoryChecks.campaignId, id))
  const total = scopeCount?.c ?? 0
  const done = checkedCount?.c ?? 0
  const pct = total ? Math.round((done / total) * 100) : 0

  // Checked rows
  const checkedRows = await db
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

  // Unchecked rows
  const checkedAssetIds = checkedRows.map((r) => r.a.id)
  const uncheckedRows = await db
    .select()
    .from(schema.campaignScopes)
    .innerJoin(schema.assets, eq(schema.assets.id, schema.campaignScopes.assetId))
    .where(
      and(
        eq(schema.campaignScopes.campaignId, id),
        checkedAssetIds.length > 0
          ? notInArray(schema.assets.id, checkedAssetIds)
          : undefined
      )
    )

  // Anomalies = not "good"
  const anomalies = checkedRows.filter((r) => r.chk.condition !== "good")

  return (
    <div className="p-6 space-y-6 max-w-6xl">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">{c.name}</h1>
          {c.description && (
            <p className="text-muted-foreground text-sm mt-1">{c.description}</p>
          )}
          <div className="flex items-center gap-2 mt-2 flex-wrap text-xs text-muted-foreground">
            <Badge variant={c.status === "active" ? "default" : "secondary"}>
              {STATUS_LABEL[c.status]}
            </Badge>
            {c.startDate && <span>Từ {c.startDate}</span>}
            {c.endDate && <span>Đến {c.endDate}</span>}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button asChild variant="outline">
            <Link href={`/campaigns/${c.id}/export`}>
              <Download className="h-4 w-4 mr-1" />
              Xuất Excel
            </Link>
          </Button>
          {isAdmin && <StatusControls id={c.id} status={c.status} />}
        </div>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Tiến độ</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3 mb-2">
            <Progress value={pct} className="flex-1" />
            <div className="text-sm font-medium whitespace-nowrap">
              {done}/{total} ({pct}%)
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3 text-center mt-4">
            <Stat label="Đã kiểm" value={done} />
            <Stat label="Chưa kiểm" value={total - done} />
            <Stat label="Bất thường" value={anomalies.length} />
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="checked">
        <TabsList>
          <TabsTrigger value="checked">Đã kiểm ({done})</TabsTrigger>
          <TabsTrigger value="unchecked">Chưa kiểm ({total - done})</TabsTrigger>
          <TabsTrigger value="anomalies">Bất thường ({anomalies.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="checked">
          <div className="border rounded-lg">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Mã</TableHead>
                  <TableHead>Tên</TableHead>
                  <TableHead>Tình trạng</TableHead>
                  <TableHead>Vị trí thực tế</TableHead>
                  <TableHead>Người kiểm</TableHead>
                  <TableHead>Thời gian</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {checkedRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      Chưa có
                    </TableCell>
                  </TableRow>
                ) : (
                  checkedRows.map((r) => (
                    <TableRow key={r.chk.id}>
                      <TableCell className="font-mono text-xs">
                        <Link href={`/assets/${r.a.id}`} className="hover:underline">
                          {r.a.code}
                        </Link>
                      </TableCell>
                      <TableCell>{r.a.name}</TableCell>
                      <TableCell>
                        <Badge
                          variant={r.chk.condition === "good" ? "default" : "destructive"}
                        >
                          {CONDITION_LABEL[r.chk.condition]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm">
                        {r.chk.actualLocation || "—"}
                      </TableCell>
                      <TableCell className="text-sm">
                        {r.inspector?.name ?? "—"}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {format(r.chk.checkedAt, "dd/MM HH:mm")}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="unchecked">
          <div className="border rounded-lg">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Mã</TableHead>
                  <TableHead>Tên</TableHead>
                  <TableHead>Nhóm</TableHead>
                  <TableHead>Vị trí gốc</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {uncheckedRows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                      Đã kiểm hết!
                    </TableCell>
                  </TableRow>
                ) : (
                  uncheckedRows.map((r) => (
                    <TableRow key={r.assets.id}>
                      <TableCell className="font-mono text-xs">
                        <Link href={`/assets/${r.assets.id}`} className="hover:underline">
                          {r.assets.code}
                        </Link>
                      </TableCell>
                      <TableCell>{r.assets.name}</TableCell>
                      <TableCell>{r.assets.category || "—"}</TableCell>
                      <TableCell>{r.assets.defaultLocation || "—"}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="anomalies">
          <div className="border rounded-lg">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Mã</TableHead>
                  <TableHead>Tên</TableHead>
                  <TableHead>Tình trạng</TableHead>
                  <TableHead>Ghi chú</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {anomalies.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center py-8 text-muted-foreground">
                      Không có
                    </TableCell>
                  </TableRow>
                ) : (
                  anomalies.map((r) => (
                    <TableRow key={r.chk.id}>
                      <TableCell className="font-mono text-xs">{r.a.code}</TableCell>
                      <TableCell>{r.a.name}</TableCell>
                      <TableCell>
                        <Badge variant="destructive">
                          {CONDITION_LABEL[r.chk.condition]}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm">{r.chk.notes || "—"}</TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>

    </div>
  )
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-md border p-3">
      <div className="text-2xl font-bold">{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  )
}

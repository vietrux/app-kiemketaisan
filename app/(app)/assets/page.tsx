import Link from "next/link"
import { db, schema } from "@/lib/db"
import { and, like, or, sql, desc, SQL, eq } from "drizzle-orm"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { getSession } from "@/lib/auth/session"
import { Plus, FileUp, QrCode, Search } from "lucide-react"
import {
  AssetRowCheckbox,
  BulkBar,
  BulkEmptySlotButton,
  ImportCsvButton,
  SelectAllCheckbox,
  SelectAllEmptyButton,
} from "./ui"

const PAGE_SIZE = 25

export default async function AssetsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; page?: string; empty?: string }>
}) {
  const sp = await searchParams
  const q = sp.q?.trim() || ""
  const category = sp.category?.trim() || ""
  const emptyFilter = sp.empty === "1"
  const page = Math.max(1, Number(sp.page) || 1)
  const session = await getSession()
  const isStaff = session?.role === "admin" || session?.role === "mod"

  const conds: SQL[] = []
  if (q) {
    conds.push(
      or(
        like(schema.assets.code, `%${q}%`),
        like(schema.assets.name, `%${q}%`)
      )!
    )
  }
  if (category) {
    conds.push(like(schema.assets.category, `%${category}%`))
  }
  if (emptyFilter) {
    conds.push(eq(schema.assets.isEmpty, 1))
  }
  const whereClause = conds.length ? and(...conds) : undefined

  const rows = await db
    .select()
    .from(schema.assets)
    .where(whereClause)
    .orderBy(desc(schema.assets.createdAt))
    .limit(PAGE_SIZE)
    .offset((page - 1) * PAGE_SIZE)

  const [{ c: total }] = await db
    .select({ c: sql<number>`count(*)` })
    .from(schema.assets)
    .where(whereClause)

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))

  const cats = await db
    .selectDistinct({ category: schema.assets.category })
    .from(schema.assets)
    .where(sql`${schema.assets.category} IS NOT NULL AND ${schema.assets.category} != ''`)
    .limit(50)

  const emptyIdsOnPage = rows.filter((r) => r.isEmpty === 1).map((r) => r.id)

  const buildQs = (extra: Record<string, string | undefined>) => {
    const qs: Record<string, string> = {}
    if (q) qs.q = q
    if (category) qs.category = category
    if (emptyFilter) qs.empty = "1"
    for (const [k, v] of Object.entries(extra)) {
      if (v === undefined) delete qs[k]
      else qs[k] = v
    }
    return new URLSearchParams(qs).toString()
  }

  return (
    <div className="p-6 space-y-5 max-w-7xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">Tài sản</h1>
          <p className="text-muted-foreground text-sm">
            Tổng cộng {total} tài sản
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {isStaff && <ImportCsvButton />}
          {isStaff && <BulkEmptySlotButton />}
          {isStaff && (
            <Button asChild>
              <Link href="/assets/new">
                <Plus className="h-4 w-4 mr-1" />
                Thêm tài sản
              </Link>
            </Button>
          )}
        </div>
      </div>

      <form className="flex items-center gap-2 flex-wrap" method="get">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            name="q"
            defaultValue={q}
            placeholder="Tìm theo mã hoặc tên..."
            className="pl-8"
          />
        </div>
        <Input
          name="category"
          defaultValue={category}
          placeholder="Nhóm"
          className="max-w-xs"
          list="cat-list"
        />
        <datalist id="cat-list">
          {cats.map((c) => c.category && <option key={c.category} value={c.category} />)}
        </datalist>
        <label className="flex items-center gap-1 text-sm">
          <input
            type="checkbox"
            name="empty"
            value="1"
            defaultChecked={emptyFilter}
          />
          Slot trống
        </label>
        <Button type="submit" variant="secondary">
          Lọc
        </Button>
        {(q || category || emptyFilter) && (
          <Button asChild variant="ghost">
            <Link href="/assets">Xoá lọc</Link>
          </Button>
        )}
      </form>

      <div className="flex items-center gap-2 flex-wrap">
        <SelectAllEmptyButton emptyIds={emptyIdsOnPage} />
      </div>

      <form id="bulk-form" action="/assets/print-qr" method="get">
        <BulkBar />
        <div className="border rounded-lg">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">
                  <SelectAllCheckbox ids={rows.map((r) => r.id)} />
                </TableHead>
                <TableHead>Mã</TableHead>
                <TableHead>Tên</TableHead>
                <TableHead>Phòng ban</TableHead>
                <TableHead>Vị trí</TableHead>
                <TableHead>Tình trạng</TableHead>
                <TableHead className="text-right">Giá cả</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-10">
                    Chưa có tài sản nào
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((a) => (
                  <TableRow key={a.id} className={a.isEmpty === 1 ? "bg-muted/30" : ""}>
                    <TableCell>
                      <AssetRowCheckbox id={a.id} />
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      <Link href={`/assets/${a.id}`} className="hover:underline">
                        {a.code}
                      </Link>
                      {a.isEmpty === 1 && (
                        <Badge variant="outline" className="ml-2 text-[10px]">
                          Trống
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Link href={`/assets/${a.id}`} className="hover:underline font-medium">
                        {a.isEmpty === 1 ? (
                          <span className="text-muted-foreground italic">(chưa điền)</span>
                        ) : (
                          a.name
                        )}
                      </Link>
                    </TableCell>
                    <TableCell className="text-sm">
                      {a.department || <span className="text-muted-foreground">—</span>}
                    </TableCell>
                    <TableCell className="text-sm">
                      {a.location || a.defaultLocation || <span className="text-muted-foreground">—</span>}
                    </TableCell>
                    <TableCell className="text-sm">
                      {a.usageStatus || <span className="text-muted-foreground">—</span>}
                    </TableCell>
                    <TableCell className="text-right text-sm">
                      {a.originalValue != null
                        ? a.originalValue.toLocaleString("vi-VN")
                        : "—"}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </form>

      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <div className="text-sm text-muted-foreground">
            Trang {page} / {totalPages}
          </div>
          <div className="flex items-center gap-2">
            {page > 1 && (
              <Button asChild variant="outline" size="sm">
                <Link href={`/assets?${buildQs({ page: String(page - 1) })}`}>
                  Trước
                </Link>
              </Button>
            )}
            {page < totalPages && (
              <Button asChild variant="outline" size="sm">
                <Link href={`/assets?${buildQs({ page: String(page + 1) })}`}>
                  Sau
                </Link>
              </Button>
            )}
          </div>
        </div>
      )}
      <QrCode className="hidden" />
      <FileUp className="hidden" />
    </div>
  )
}

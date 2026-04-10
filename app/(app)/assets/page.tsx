import Link from "next/link"
import { db, schema } from "@/lib/db"
import { and, like, or, sql, desc, SQL } from "drizzle-orm"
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
import { AssetRowCheckbox, BulkBar, ImportCsvButton } from "./ui"

const PAGE_SIZE = 25

export default async function AssetsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; category?: string; page?: string }>
}) {
  const sp = await searchParams
  const q = sp.q?.trim() || ""
  const category = sp.category?.trim() || ""
  const page = Math.max(1, Number(sp.page) || 1)
  const session = await getSession()
  const isAdmin = session?.role === "admin"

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

  // Distinct categories for filter hint
  const cats = await db
    .selectDistinct({ category: schema.assets.category })
    .from(schema.assets)
    .where(sql`${schema.assets.category} IS NOT NULL AND ${schema.assets.category} != ''`)
    .limit(50)

  return (
    <div className="p-6 space-y-5 max-w-7xl">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-bold">Tài sản</h1>
          <p className="text-muted-foreground text-sm">
            Tổng cộng {total} tài sản
          </p>
        </div>
        <div className="flex items-center gap-2">
          {isAdmin && <ImportCsvButton />}
          {isAdmin && (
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
        <Button type="submit" variant="secondary">
          Lọc
        </Button>
        {(q || category) && (
          <Button asChild variant="ghost">
            <Link href="/assets">Xoá lọc</Link>
          </Button>
        )}
      </form>

      <form id="bulk-form" action="/assets/print-qr" method="get">
        <BulkBar />
        <div className="border rounded-lg">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10"></TableHead>
                <TableHead>Mã</TableHead>
                <TableHead>Tên</TableHead>
                <TableHead>Nhóm</TableHead>
                <TableHead>Vị trí gốc</TableHead>
                <TableHead className="text-right">Giá gốc</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-10">
                    Chưa có tài sản nào
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>
                      <AssetRowCheckbox id={a.id} />
                    </TableCell>
                    <TableCell className="font-mono text-xs">
                      <Link href={`/assets/${a.id}`} className="hover:underline">
                        {a.code}
                      </Link>
                    </TableCell>
                    <TableCell>
                      <Link href={`/assets/${a.id}`} className="hover:underline font-medium">
                        {a.name}
                      </Link>
                    </TableCell>
                    <TableCell>
                      {a.category ? (
                        <Badge variant="secondary">{a.category}</Badge>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell className="text-sm">
                      {a.defaultLocation || <span className="text-muted-foreground">—</span>}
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
                <Link
                  href={`/assets?${new URLSearchParams({
                    ...(q ? { q } : {}),
                    ...(category ? { category } : {}),
                    page: String(page - 1),
                  }).toString()}`}
                >
                  Trước
                </Link>
              </Button>
            )}
            {page < totalPages && (
              <Button asChild variant="outline" size="sm">
                <Link
                  href={`/assets?${new URLSearchParams({
                    ...(q ? { q } : {}),
                    ...(category ? { category } : {}),
                    page: String(page + 1),
                  }).toString()}`}
                >
                  Sau
                </Link>
              </Button>
            )}
          </div>
        </div>
      )}
      {/* marker for tree-shake guarantee */}
      <QrCode className="hidden" />
      <FileUp className="hidden" />
    </div>
  )
}

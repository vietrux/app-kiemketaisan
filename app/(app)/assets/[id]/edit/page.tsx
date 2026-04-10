import { db, schema } from "@/lib/db"
import { eq } from "drizzle-orm"
import { notFound } from "next/navigation"
import { AssetForm } from "../../asset-form"

export default async function EditAssetPage({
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
  const a = rows[0]
  return (
    <div className="p-6 max-w-2xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Sửa tài sản</h1>
      </div>
      <AssetForm
        mode="edit"
        initial={{
          id: a.id,
          code: a.code,
          name: a.name,
          category: a.category,
          defaultLocation: a.defaultLocation,
          purchaseDate: a.purchaseDate,
          originalValue: a.originalValue,
          notes: a.notes,
        }}
      />
    </div>
  )
}

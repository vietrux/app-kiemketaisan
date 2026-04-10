import { CampaignForm } from "./form"
import { db, schema } from "@/lib/db"
import { sql } from "drizzle-orm"

export default async function NewCampaignPage() {
  const cats = await db
    .selectDistinct({ category: schema.assets.category })
    .from(schema.assets)
    .where(sql`${schema.assets.category} IS NOT NULL AND ${schema.assets.category} != ''`)
  return (
    <div className="p-6 max-w-2xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Tạo đợt kiểm kê</h1>
        <p className="text-muted-foreground text-sm">
          Chọn phạm vi: toàn bộ tài sản, theo nhóm, hoặc chọn thủ công.
        </p>
      </div>
      <CampaignForm
        categories={cats.map((c) => c.category!).filter(Boolean) as string[]}
      />
    </div>
  )
}

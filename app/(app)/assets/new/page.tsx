import { AssetForm } from "../asset-form"

export default function NewAssetPage() {
  return (
    <div className="p-6 max-w-2xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold">Thêm tài sản mới</h1>
        <p className="text-muted-foreground text-sm">
          Điền thông tin tài sản. Hệ thống sẽ tự sinh mã QR khi lưu.
        </p>
      </div>
      <AssetForm mode="create" />
    </div>
  )
}

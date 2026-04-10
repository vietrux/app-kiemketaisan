"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "sonner"
import { createAssetAction, updateAssetAction } from "./actions"

type Initial = {
  id?: number
  code?: string
  name?: string
  category?: string | null
  defaultLocation?: string | null
  purchaseDate?: string | null
  originalValue?: number | null
  notes?: string | null
}

export function AssetForm({
  mode,
  initial,
}: {
  mode: "create" | "edit"
  initial?: Initial
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [form, setForm] = useState({
    code: initial?.code ?? "",
    name: initial?.name ?? "",
    category: initial?.category ?? "",
    defaultLocation: initial?.defaultLocation ?? "",
    purchaseDate: initial?.purchaseDate ?? "",
    originalValue:
      initial?.originalValue != null ? String(initial.originalValue) : "",
    notes: initial?.notes ?? "",
  })

  const up = <K extends keyof typeof form>(k: K, v: string) =>
    setForm((f) => ({ ...f, [k]: v }))

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    startTransition(async () => {
      if (mode === "create") {
        const res = await createAssetAction(form)
        if (!res.ok) toast.error(res.error)
        else {
          toast.success("Đã tạo tài sản")
          router.push(`/assets/${res.data?.id}`)
        }
      } else if (initial?.id) {
        const res = await updateAssetAction(initial.id, form)
        if (!res.ok) toast.error(res.error)
        else {
          toast.success("Đã cập nhật")
          router.push(`/assets/${initial.id}`)
          router.refresh()
        }
      }
    })
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="code">Mã tài sản *</Label>
          <Input
            id="code"
            value={form.code}
            onChange={(e) => up("code", e.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="name">Tên tài sản *</Label>
          <Input
            id="name"
            value={form.name}
            onChange={(e) => up("name", e.target.value)}
            required
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="category">Nhóm</Label>
          <Input
            id="category"
            value={form.category}
            onChange={(e) => up("category", e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="defaultLocation">Vị trí gốc</Label>
          <Input
            id="defaultLocation"
            value={form.defaultLocation}
            onChange={(e) => up("defaultLocation", e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="purchaseDate">Ngày mua</Label>
          <Input
            id="purchaseDate"
            type="date"
            value={form.purchaseDate}
            onChange={(e) => up("purchaseDate", e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="originalValue">Giá gốc (VND)</Label>
          <Input
            id="originalValue"
            type="number"
            min="0"
            step="1000"
            value={form.originalValue}
            onChange={(e) => up("originalValue", e.target.value)}
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor="notes">Ghi chú</Label>
        <Textarea
          id="notes"
          rows={3}
          value={form.notes}
          onChange={(e) => up("notes", e.target.value)}
        />
      </div>
      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Đang lưu..." : mode === "create" ? "Tạo mới" : "Lưu"}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={() => router.back()}
          disabled={pending}
        >
          Huỷ
        </Button>
      </div>
    </form>
  )
}

"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { toast } from "sonner"
import { createAssetAction, updateAssetAction } from "./actions"
import {
  DEPARTMENT_OPTIONS,
  LOCATION_OPTIONS,
  USAGE_STATUS_OPTIONS,
} from "@/lib/assets/schema"

type Initial = {
  id?: number
  code?: string
  name?: string
  category?: string | null
  defaultLocation?: string | null
  purchaseDate?: string | null
  origin?: string | null
  originalValue?: number | null
  notes?: string | null
  userName?: string | null
  department?: string | null
  location?: string | null
  usageStatus?: string | null
}

// Choice field with radio options + "other" free text fallback.
function ChoiceField({
  label,
  required,
  options,
  value,
  onChange,
  name,
}: {
  label: string
  required?: boolean
  options: readonly string[]
  value: string
  onChange: (v: string) => void
  name: string
}) {
  const isOther = value !== "" && !options.includes(value)
  const [mode, setMode] = useState<"preset" | "other">(isOther ? "other" : "preset")
  const [otherVal, setOtherVal] = useState(isOther ? value : "")
  const presetVal = mode === "preset" ? value : ""

  return (
    <div className="space-y-2">
      <Label>
        {label} {required && <span className="text-destructive">*</span>}
      </Label>
      <RadioGroup
        value={mode === "other" ? "__other__" : presetVal}
        onValueChange={(v) => {
          if (v === "__other__") {
            setMode("other")
            onChange(otherVal)
          } else {
            setMode("preset")
            onChange(v)
          }
        }}
        className="grid grid-cols-1 sm:grid-cols-2 gap-2"
      >
        {options.map((opt) => (
          <label
            key={opt}
            className="flex items-center gap-2 p-2.5 border rounded-md cursor-pointer hover:bg-accent/40"
          >
            <RadioGroupItem value={opt} id={`${name}-${opt}`} />
            <span className="text-sm">{opt}</span>
          </label>
        ))}
        <label className="flex items-center gap-2 p-2.5 border rounded-md cursor-pointer hover:bg-accent/40 sm:col-span-2">
          <RadioGroupItem value="__other__" id={`${name}-other`} />
          <span className="text-sm">Khác:</span>
          <Input
            className="h-8 flex-1"
            placeholder="Nhập giá trị khác..."
            value={otherVal}
            onFocus={() => {
              setMode("other")
              onChange(otherVal)
            }}
            onChange={(e) => {
              setOtherVal(e.target.value)
              if (mode === "other") onChange(e.target.value)
            }}
          />
        </label>
      </RadioGroup>
    </div>
  )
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
    code: initial?.code ?? "TS-HC-2026-",
    name: initial?.name ?? "",
    category: initial?.category ?? "",
    defaultLocation: initial?.defaultLocation ?? "",
    purchaseDate: initial?.purchaseDate ?? "",
    origin: initial?.origin ?? "",
    originalValue:
      initial?.originalValue != null ? String(initial.originalValue) : "",
    notes: initial?.notes ?? "",
    userName: initial?.userName ?? "",
    department: initial?.department ?? "",
    location: initial?.location ?? "",
    usageStatus: initial?.usageStatus ?? "",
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
    <form onSubmit={onSubmit} className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label htmlFor="userName">Người sử dụng</Label>
          <Input
            id="userName"
            value={form.userName}
            onChange={(e) => up("userName", e.target.value)}
            placeholder="VD: Nguyễn Văn A"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="code">Mã tài sản *</Label>
          <Input
            id="code"
            value={form.code}
            onChange={(e) => up("code", e.target.value)}
            required
            placeholder="TS-HC-2026-000001"
          />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <Label htmlFor="name">Tên TS/CCDC *</Label>
          <Input
            id="name"
            value={form.name}
            onChange={(e) => up("name", e.target.value)}
            required
          />
        </div>
      </div>

      <ChoiceField
        label="Phòng ban sử dụng"
        required
        options={DEPARTMENT_OPTIONS}
        value={form.department}
        onChange={(v) => up("department", v)}
        name="department"
      />

      <ChoiceField
        label="Vị trí"
        required
        options={LOCATION_OPTIONS}
        value={form.location}
        onChange={(v) => up("location", v)}
        name="location"
      />

      <ChoiceField
        label="Tình trạng sử dụng"
        required
        options={USAGE_STATUS_OPTIONS}
        value={form.usageStatus}
        onChange={(v) => up("usageStatus", v)}
        name="usageStatus"
      />

      <details className="border rounded-md p-3">
        <summary className="cursor-pointer text-sm font-medium">
          Thông tin bổ sung
        </summary>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-3">
          <div className="space-y-2">
            <Label htmlFor="category">Nhóm</Label>
            <Input
              id="category"
              value={form.category}
              onChange={(e) => up("category", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="defaultLocation">Vị trí chi tiết</Label>
            <Input
              id="defaultLocation"
              value={form.defaultLocation}
              onChange={(e) => up("defaultLocation", e.target.value)}
              placeholder="VD: Kệ A3, tầng 2..."
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="purchaseDate">Ngày nhập</Label>
            <Input
              id="purchaseDate"
              type="date"
              value={form.purchaseDate}
              onChange={(e) => up("purchaseDate", e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="origin">Xuất xứ</Label>
            <Input
              id="origin"
              value={form.origin}
              onChange={(e) => up("origin", e.target.value)}
              placeholder="VD: Việt Nam, Nhật Bản..."
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="originalValue">Giá cả (VND)</Label>
            <Input
              id="originalValue"
              type="number"
              min="0"
              step="1000"
              value={form.originalValue}
              onChange={(e) => up("originalValue", e.target.value)}
            />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="notes">Ghi chú</Label>
            <Textarea
              id="notes"
              rows={3}
              value={form.notes}
              onChange={(e) => up("notes", e.target.value)}
            />
          </div>
        </div>
      </details>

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

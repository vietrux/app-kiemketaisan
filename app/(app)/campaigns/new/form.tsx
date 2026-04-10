"use client"

import { useState, useTransition, useEffect } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Checkbox } from "@/components/ui/checkbox"
import { toast } from "sonner"
import { createCampaignAction, searchAssetsForScope } from "../actions"

type ScopeAsset = { id: number; code: string; name: string; category: string | null }

export function CampaignForm({ categories }: { categories: string[] }) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [startDate, setStartDate] = useState("")
  const [endDate, setEndDate] = useState("")
  const [scopeMode, setScopeMode] = useState<"all" | "category" | "ids">("all")
  const [scopeCategory, setScopeCategory] = useState("")
  const [q, setQ] = useState("")
  const [options, setOptions] = useState<ScopeAsset[]>([])
  const [picked, setPicked] = useState<Map<number, ScopeAsset>>(new Map())

  useEffect(() => {
    if (scopeMode !== "ids") return
    const t = setTimeout(async () => {
      const rows = await searchAssetsForScope(q)
      setOptions(rows)
    }, 250)
    return () => clearTimeout(t)
  }, [q, scopeMode])

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    startTransition(async () => {
      const res = await createCampaignAction({
        name,
        description,
        startDate,
        endDate,
        scopeMode,
        scopeCategory,
        scopeIds: Array.from(picked.keys()),
      })
      if (!res.ok) toast.error(res.error)
      else {
        toast.success("Đã tạo đợt kiểm kê")
        router.push(`/campaigns/${res.data?.id}`)
      }
    })
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      <div className="space-y-2">
        <Label htmlFor="name">Tên đợt *</Label>
        <Input
          id="name"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="description">Mô tả</Label>
        <Textarea
          id="description"
          rows={2}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          <Label htmlFor="startDate">Bắt đầu</Label>
          <Input
            id="startDate"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor="endDate">Kết thúc</Label>
          <Input
            id="endDate"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
          />
        </div>
      </div>

      <div className="space-y-3">
        <Label>Phạm vi</Label>
        <RadioGroup
          value={scopeMode}
          onValueChange={(v) => setScopeMode(v as "all" | "category" | "ids")}
          className="space-y-2"
        >
          <label className="flex items-center gap-2 p-3 border rounded-md cursor-pointer">
            <RadioGroupItem value="all" />
            <span className="text-sm">Toàn bộ tài sản</span>
          </label>
          <label className="flex items-center gap-2 p-3 border rounded-md cursor-pointer">
            <RadioGroupItem value="category" />
            <span className="text-sm">Theo nhóm</span>
          </label>
          <label className="flex items-center gap-2 p-3 border rounded-md cursor-pointer">
            <RadioGroupItem value="ids" />
            <span className="text-sm">Chọn thủ công</span>
          </label>
        </RadioGroup>

        {scopeMode === "category" && (
          <div className="space-y-2">
            <Label>Nhóm</Label>
            <Input
              value={scopeCategory}
              onChange={(e) => setScopeCategory(e.target.value)}
              placeholder="Nhập hoặc chọn..."
              list="cat-hints"
            />
            <datalist id="cat-hints">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </div>
        )}

        {scopeMode === "ids" && (
          <div className="space-y-3 border rounded-md p-3">
            <Input
              placeholder="Tìm theo mã..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
            <div className="max-h-64 overflow-y-auto space-y-1">
              {options.map((o) => {
                const checked = picked.has(o.id)
                return (
                  <label
                    key={o.id}
                    className="flex items-center gap-2 text-sm py-1 cursor-pointer"
                  >
                    <Checkbox
                      checked={checked}
                      onCheckedChange={(v) => {
                        setPicked((prev) => {
                          const next = new Map(prev)
                          if (v) next.set(o.id, o)
                          else next.delete(o.id)
                          return next
                        })
                      }}
                    />
                    <span className="font-mono text-xs">{o.code}</span>
                    <span className="truncate">{o.name}</span>
                  </label>
                )
              })}
            </div>
            <div className="text-xs text-muted-foreground">
              Đã chọn: {picked.size}
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2">
        <Button type="submit" disabled={pending}>
          {pending ? "Đang tạo..." : "Tạo đợt"}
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

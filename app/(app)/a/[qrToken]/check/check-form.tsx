"use client"

import { useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { toast } from "sonner"
import { Plus, X, Loader2 } from "lucide-react"
import { submitInventoryCheck } from "../../../campaigns/actions"

type Condition = "good" | "damaged" | "missing" | "needs_repair"
const CONDITIONS: { v: Condition; label: string }[] = [
  { v: "good", label: "Tốt" },
  { v: "damaged", label: "Hư hỏng" },
  { v: "needs_repair", label: "Cần sửa" },
  { v: "missing", label: "Mất" },
]

const MAX_IMAGES = 5

export function CheckForm({
  qrToken,
  defaultLocation,
  alreadyChecked,
  canOverride,
}: {
  qrToken: string
  defaultLocation: string
  alreadyChecked: boolean
  canOverride: boolean
}) {
  const router = useRouter()
  const [pending, startTransition] = useTransition()
  const [actualLocation, setActualLocation] = useState(defaultLocation)
  const [condition, setCondition] = useState<Condition>("good")
  const [notes, setNotes] = useState("")
  const [uploadingCount, setUploadingCount] = useState(0)
  const [images, setImages] = useState<{ key: string; previewUrl: string }[]>([])
  const inputRef = useRef<HTMLInputElement>(null)

  const uploading = uploadingCount > 0
  const canAddMore = images.length < MAX_IMAGES

  const handleFiles = async (files: FileList) => {
    const remaining = MAX_IMAGES - images.length
    const picked = Array.from(files).slice(0, remaining)
    if (picked.length < files.length) {
      toast.warning(`Chỉ nhận ${remaining} ảnh (tối đa ${MAX_IMAGES})`)
    }
    setUploadingCount((c) => c + picked.length)
    for (const file of picked) {
      try {
        if (!file.type.startsWith("image/")) continue
        const fd = new FormData()
        fd.append("qrToken", qrToken)
        fd.append("file", file)
        const res = await fetch("/api/upload/check-image", {
          method: "POST",
          body: fd,
        })
        const json = await res.json()
        if (!res.ok || !json.ok) {
          toast.error(json.error || `Upload thất bại: ${file.name}`)
          continue
        }
        const previewUrl = URL.createObjectURL(file)
        setImages((prev) => [...prev, { key: json.data.key, previewUrl }])
      } finally {
        setUploadingCount((c) => c - 1)
      }
    }
  }

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    startTransition(async () => {
      const res = await submitInventoryCheck({
        qrToken,
        actualLocation,
        condition,
        notes,
        imageKeys: images.map((i) => i.key),
        override: alreadyChecked && canOverride,
      })
      if (!res.ok) toast.error(res.error)
      else {
        toast.success("Đã lưu kiểm kê")
        router.push(`/a/${qrToken}`)
        router.refresh()
      }
    })
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {alreadyChecked && (
        <Alert variant={canOverride ? "default" : "destructive"}>
          <AlertDescription>
            {canOverride
              ? "Tài sản đã được kiểm kê. Gửi lần nữa sẽ ghi đè dữ liệu cũ."
              : "Tài sản đã được kiểm kê trong đợt này. Chỉ quản trị viên mới có thể ghi đè."}
          </AlertDescription>
        </Alert>
      )}

      <div className="space-y-2">
        <Label htmlFor="actualLocation">Vị trí thực tế</Label>
        <Input
          id="actualLocation"
          value={actualLocation}
          onChange={(e) => setActualLocation(e.target.value)}
          placeholder="VD: Phòng 201 tầng 2"
        />
      </div>

      <div className="space-y-2">
        <Label>Tình trạng *</Label>
        <RadioGroup
          value={condition}
          onValueChange={(v) => setCondition(v as Condition)}
          className="grid grid-cols-2 gap-2"
        >
          {CONDITIONS.map((c) => (
            <label
              key={c.v}
              className="flex items-center gap-2 p-3 border rounded-md cursor-pointer"
            >
              <RadioGroupItem value={c.v} />
              <span className="text-sm font-medium">{c.label}</span>
            </label>
          ))}
        </RadioGroup>
      </div>

      <div className="space-y-2">
        <Label htmlFor="notes">Ghi chú</Label>
        <Textarea
          id="notes"
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
        />
      </div>

      <div className="space-y-2">
        <Label>
          Hình ảnh ({images.length}/{MAX_IMAGES})
        </Label>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          capture="environment"
          multiple
          className="hidden"
          disabled={uploading}
          onChange={(e) => {
            if (e.target.files) handleFiles(e.target.files)
            e.target.value = ""
          }}
        />
        <div className="grid grid-cols-3 gap-2">
          {images.map((img, i) => (
            <div key={img.key} className="relative aspect-square">
              <div className="h-full w-full overflow-hidden rounded-lg border bg-muted">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={img.previewUrl}
                  alt=""
                  className="object-cover w-full h-full"
                />
              </div>
              <button
                type="button"
                onClick={() =>
                  setImages((prev) => prev.filter((_, j) => j !== i))
                }
                className="absolute top-1 right-1 bg-destructive text-destructive-foreground rounded-full p-1"
                aria-label="Xoá ảnh"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ))}
          {canAddMore && (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              disabled={uploading}
              className="aspect-square rounded-lg border-2 border-dashed border-muted-foreground/30 hover:border-primary/60 hover:bg-accent/40 focus:outline-none focus:ring-2 focus:ring-ring transition flex flex-col items-center justify-center gap-1 text-muted-foreground"
              aria-label="Thêm ảnh"
            >
              {uploading ? (
                <Loader2 className="h-6 w-6 animate-spin" />
              ) : (
                <>
                  <div className="rounded-full bg-muted p-2">
                    <Plus className="h-5 w-5" />
                  </div>
                  <span className="text-[11px] font-medium">Thêm ảnh</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      <Button
        type="submit"
        className="w-full h-12 text-base"
        disabled={pending || uploading || (alreadyChecked && !canOverride)}
      >
        {pending ? "Đang gửi..." : alreadyChecked && canOverride ? "Ghi đè kiểm kê" : "Gửi kiểm kê"}
      </Button>
    </form>
  )
}

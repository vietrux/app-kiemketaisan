"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Card, CardContent } from "@/components/ui/card"
import { toast } from "sonner"
import { Camera, X } from "lucide-react"
import {
  submitInventoryCheck,
  requestCheckImageUpload,
  finalizeCheckImage,
} from "../../../campaigns/actions"

type Condition = "good" | "damaged" | "missing" | "needs_repair"
const CONDITIONS: { v: Condition; label: string }[] = [
  { v: "good", label: "Tốt" },
  { v: "damaged", label: "Hư hỏng" },
  { v: "needs_repair", label: "Cần sửa" },
  { v: "missing", label: "Mất" },
]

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
  const [uploading, setUploading] = useState(false)
  const [images, setImages] = useState<{ key: string; previewUrl: string }[]>([])

  const handleFiles = async (files: FileList) => {
    setUploading(true)
    try {
      for (const file of Array.from(files)) {
        if (!file.type.startsWith("image/")) continue
        const presign = await requestCheckImageUpload({
          qrToken,
          filename: file.name,
          contentType: file.type,
        })
        if (!presign.ok || !presign.data) {
          toast.error(presign.ok ? "Lỗi" : presign.error)
          continue
        }
        const put = await fetch(presign.data.uploadUrl, {
          method: "PUT",
          headers: { "Content-Type": file.type },
          body: file,
        })
        if (!put.ok) {
          toast.error(`Upload thất bại: ${file.name}`)
          continue
        }
        const fin = await finalizeCheckImage(presign.data.key)
        if (!fin.ok) {
          toast.error(fin.error)
          continue
        }
        const previewUrl = URL.createObjectURL(file)
        setImages((prev) => [...prev, { key: presign.data!.key, previewUrl }])
      }
    } finally {
      setUploading(false)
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
        <Label>Hình ảnh</Label>
        <input
          id="check-photo"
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
        <Button
          type="button"
          variant="outline"
          className="w-full h-12"
          disabled={uploading}
          onClick={() => document.getElementById("check-photo")?.click()}
        >
          <Camera className="h-5 w-5 mr-2" />
          {uploading ? "Đang tải..." : "Chụp / chọn ảnh"}
        </Button>
        {images.length > 0 && (
          <div className="grid grid-cols-3 gap-2 mt-2">
            {images.map((img, i) => (
              <div key={img.key} className="relative aspect-square">
                <Card className="h-full overflow-hidden">
                  <CardContent className="p-0 h-full">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={img.previewUrl}
                      alt=""
                      className="object-cover w-full h-full"
                    />
                  </CardContent>
                </Card>
                <button
                  type="button"
                  onClick={() =>
                    setImages((prev) => prev.filter((_, j) => j !== i))
                  }
                  className="absolute top-1 right-1 bg-destructive text-destructive-foreground rounded-full p-1"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
          </div>
        )}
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

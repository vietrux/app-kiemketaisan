"use client"

import { useRef, useState, useTransition } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { toast } from "sonner"
import { Trash2, Plus, Loader2 } from "lucide-react"
import Image from "next/image"
import { deleteAssetImage } from "../actions"

type Img = {
  id: number
  objectKey: string
  sortOrder: number
}

const MAX_IMAGES = 5

export function AssetImages({
  assetId,
  initial,
  isAdmin,
}: {
  assetId: number
  initial: Img[]
  isAdmin: boolean
}) {
  const [images, setImages] = useState<Img[]>(initial)
  const [uploadingCount, setUploadingCount] = useState(0)
  const [, startTransition] = useTransition()
  const inputRef = useRef<HTMLInputElement>(null)

  const canAddMore = images.length < MAX_IMAGES
  const uploading = uploadingCount > 0

  const openPicker = () => {
    if (!canAddMore) {
      toast.error(`Tối đa ${MAX_IMAGES} ảnh`)
      return
    }
    inputRef.current?.click()
  }

  const handleFiles = async (files: FileList) => {
    const remaining = MAX_IMAGES - images.length
    const picked = Array.from(files).slice(0, remaining)
    if (picked.length < files.length) {
      toast.warning(`Chỉ nhận ${remaining} ảnh (đã có ${images.length}/${MAX_IMAGES})`)
    }
    setUploadingCount((c) => c + picked.length)
    for (const file of picked) {
      try {
        if (!file.type.startsWith("image/")) {
          toast.error(`Bỏ qua ${file.name}: không phải ảnh`)
          continue
        }
        const fd = new FormData()
        fd.append("assetId", String(assetId))
        fd.append("file", file)
        const res = await fetch("/api/upload/asset-image", {
          method: "POST",
          body: fd,
        })
        const json = await res.json()
        if (!res.ok || !json.ok) {
          toast.error(json.error || `Upload thất bại: ${file.name}`)
          continue
        }
        setImages((prev) => [
          ...prev,
          {
            id: json.data.id,
            objectKey: json.data.objectKey,
            sortOrder: json.data.sortOrder,
          },
        ])
      } finally {
        setUploadingCount((c) => c - 1)
      }
    }
  }

  const onDelete = (id: number) => {
    if (!confirm("Xoá ảnh này?")) return
    startTransition(async () => {
      const res = await deleteAssetImage(id)
      if (!res.ok) toast.error(res.error)
      else {
        setImages((prev) => prev.filter((i) => i.id !== id))
        toast.success("Đã xoá")
      }
    })
  }

  // Admin and mod (kiểm kê viên) may upload/delete images.
  const canEdit = isAdmin || true // image upload is staff-wide; server enforces

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          Hình ảnh thực tế ({images.length}/{MAX_IMAGES})
        </CardTitle>
      </CardHeader>
      <CardContent>
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          multiple
          className="hidden"
          disabled={uploading}
          onChange={(e) => {
            if (e.target.files) handleFiles(e.target.files)
            e.target.value = ""
          }}
        />
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {images.map((img) => (
            <div key={img.id} className="relative group">
              <div className="aspect-square rounded-lg overflow-hidden border bg-muted">
                <Image
                  src={`/api/img/${img.objectKey}`}
                  alt=""
                  width={400}
                  height={400}
                  unoptimized
                  className="object-cover w-full h-full"
                />
              </div>
              {canEdit && (
                <button
                  type="button"
                  className="absolute top-1 right-1 bg-destructive text-destructive-foreground rounded-md p-1 opacity-0 group-hover:opacity-100 focus:opacity-100 transition"
                  onClick={() => onDelete(img.id)}
                  aria-label="Xoá ảnh"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
          {canEdit && canAddMore && (
            <button
              type="button"
              onClick={openPicker}
              disabled={uploading}
              className="aspect-square rounded-lg border-2 border-dashed border-muted-foreground/30 hover:border-primary/60 hover:bg-accent/40 focus:outline-none focus:ring-2 focus:ring-ring transition flex flex-col items-center justify-center gap-2 text-muted-foreground"
              aria-label="Thêm ảnh"
            >
              {uploading ? (
                <Loader2 className="h-8 w-8 animate-spin" />
              ) : (
                <>
                  <div className="rounded-full bg-muted p-3">
                    <Plus className="h-6 w-6" />
                  </div>
                  <span className="text-xs font-medium">Thêm ảnh</span>
                </>
              )}
            </button>
          )}
        </div>
        {images.length === 0 && !canEdit && (
          <div className="text-sm text-muted-foreground py-6 text-center">
            Chưa có ảnh nào
          </div>
        )}
      </CardContent>
    </Card>
  )
}
